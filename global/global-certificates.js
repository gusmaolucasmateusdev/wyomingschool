/* Etapa 20 — Certificados. Emissão e revogação somente pelas RPCs do V2.
 * PDF utiliza a fotografia imutável do certificado emitido, não metas do curso. */
(() => {
"use strict";
const A=window.WyomingAccount;
const cols="id,verification_code,user_id,language_id,requirement_id,student_name,language_name,certificate_code,certificate_title,completed_lessons,workload_minutes,issued_at,is_revoked,revoked_at,revoked_by,revocation_reason";
const el=(tag,cls,txt)=>A.node(tag,cls,txt);
const btn=(txt,fn,cls="outline")=>{const b=el("button",cls,txt);b.type="button";b.addEventListener("click",fn);return b;};
const valid=A.validId;
const qty=v=>v!==null&&v!==undefined&&Number.isFinite(Number(v))?Number(v).toLocaleString("pt-BR"):"—";
const duration=v=>{const n=Number(v);return v!=null&&Number.isSafeInteger(n)&&n>0?Math.floor(n/60)+"h "+String(n%60).padStart(2,"0")+"min":"A definir";};
const date=v=>v&&Number.isFinite(Date.parse(v))?new Date(v).toLocaleDateString("pt-BR",{timeZone:"America/Belem"}):"—";
const empty=txt=>el("p","empty",txt);
function header(title,description){const h=el("div","heading"),c=el("div");c.append(el("h2","",title),el("p","",description));h.append(c);return h;}
function row(...xs){const r=el("div","certificate-actions");r.append(...xs);return r;}
function verificationLink(code=null){
 const a=el("a","outline","Validar certificado ↗"),u=new URL("validar.html",window.location.href);
 if(code)u.searchParams.set("code",code);
 a.href=u.href;a.target="_blank";a.rel="noopener noreferrer";return a;
}
function demo(ctx){
 const box=el("div","certificate-demo"),msg=el("p","muted");msg.setAttribute("role","status");
 const b=btn("Baixar modelo em PDF",async()=>{if(b.disabled||!ctx.active())return;b.disabled=true;msg.textContent="Preparando modelo…";try{if(await window.WyomingGlobalCertificatePDF.download({},true,ctx.active)&&ctx.active())msg.textContent="Modelo gerado, sem validade acadêmica.";}catch(e){if(ctx.active())msg.textContent=e.message||"Não foi possível gerar o modelo.";}finally{b.disabled=false;}},"outline");
 box.append(el("p","muted","Os certificados comprovam a conclusão da trilha curricular; não equivalem a exame independente de proficiência."),row(b,verificationLink()),msg);return box;
}
async function ownRows(ctx){
 const out=[],size=250;
 for(let start=0;;start+=size){
   if(!ctx.active())return [];
   let q=A.db().from("certificates").select(cols).eq("user_id",ctx.userId);
   if(ctx.languageId)q=q.eq("language_id",ctx.languageId);
   const rows=await A.read(q.order("issued_at",{ascending:false}).order("id",{ascending:true}).range(start,start+size-1));
   if(!Array.isArray(rows))throw Error("invalid_certificate_rows");
   out.push(...rows.filter(r=>r.user_id===ctx.userId&&valid(r.id)&&(!ctx.languageId||r.language_id===ctx.languageId)));
   if(rows.length<size)return out;
 }
}
async function reloadCertificate(r,ctx,isAdmin){
 if(!ctx.active())throw Error("inactive");
 let q=A.db().from("certificates").select(cols).eq("id",r.id).eq("language_id",r.language_id);
 if(!isAdmin)q=q.eq("user_id",ctx.userId);
 const fresh=await A.read(q.single());
 if(fresh?.id!==r.id||fresh.language_id!==r.language_id||fresh.verification_code!==r.verification_code||(!isAdmin&&fresh.user_id!==ctx.userId)||fresh.is_revoked!==false)throw Error("Certificado revogado ou indisponível.");
 return fresh;
}
function issuedCard(r,ctx,isAdmin=false,afterRevoke=null){
 const c=el("article",isAdmin?"admin-record certificate-card":"activity certificate-card"),top=el("div","certificate-top");
 const baseActive=ctx.active;ctx={...ctx,active:()=>baseActive()&&c.isConnected};
 const revoked=r.is_revoked!==false;
 top.append(el("span","eyebrow",r.language_name||"Idioma"),el("span","status-chip"+(revoked?"":" available"),revoked?"Revogado":"Emitido"));
 c.append(top,el("h3","",r.certificate_title||"Certificado"),el("p","",r.student_name||""),el("p","muted",qty(r.completed_lessons)+" aulas · "+duration(r.workload_minutes)+" · Emissão: "+date(r.issued_at)));
 if(valid(r.verification_code))c.append(el("p","certificate-code",r.verification_code));
 const msg=el("p","muted");msg.setAttribute("role","status");
 const controls=row();
 if(!revoked){
   const download=btn("Baixar PDF",async()=>{
     if(download.disabled||!ctx.active())return;download.disabled=true;msg.textContent="Conferindo o registro…";
     try{
       const fresh=await reloadCertificate(r,ctx,isAdmin);if(!ctx.active())return;
       await window.WyomingGlobalCertificatePDF.download(fresh,false,ctx.active);if(ctx.active())msg.textContent="PDF preparado.";
     }catch(e){if(ctx.active())msg.textContent=e?.message==="Certificado revogado ou indisponível."?e.message:"Não foi possível baixar. Confira a autorização e a conexão.";}
     finally{download.disabled=false;}
   },"primary");
   controls.append(download);
 }
 if(valid(r.verification_code))controls.append(verificationLink(r.verification_code));
 if(isAdmin&&!revoked&&afterRevoke){
   const revoke=btn("Revogar",async()=>{
     if(ctx.busy()||!ctx.active())return;
     const reason=window.prompt("Informe o motivo da revogação (5 a 1000 caracteres).");
     if(reason==null)return;const why=reason.trim();
     if(why.length<5||why.length>1000){msg.textContent="Informe uma justificativa de 5 a 1000 caracteres.";return;}
     if(!window.confirm("Revogar definitivamente este certificado de "+r.student_name+"? A verificação pública deixará de indicar validade."))return;
     revoke.disabled=true;
     try{await ctx.mutate(()=>ctx.rpc("revoke_certificate",{p_certificate_id:r.id,p_reason:why}));if(ctx.active())await afterRevoke();}
     catch{if(ctx.active())msg.textContent="Não foi possível confirmar a revogação. Atualize a lista antes de tentar novamente.";}
     finally{revoke.disabled=false;}
   },"outline admin-danger");controls.append(revoke);
 }
 if(revoked&&isAdmin)c.append(el("p","muted","Revogado em: "+date(r.revoked_at)+(r.revocation_reason?" · "+r.revocation_reason:"")));
 if(controls.children.length)c.append(controls);
 c.append(msg);return c;
}
async function student(root,ctx){
 if(!ctx.active()||!valid(ctx.userId))return;
 root.setAttribute("aria-busy","true");root.replaceChildren(el("p","loading","Consultando certificados…"));
 try{
   const [issued,status]=await Promise.all([ownRows(ctx),ctx.languageId?ctx.rpc("get_my_certificate_status",{p_language_id:ctx.languageId}):Promise.resolve([])]);
   if(!ctx.active())return;
   if(!Array.isArray(status))throw Error("invalid_certificate_status");
   const requirements=status.filter(r=>r.language_id===ctx.languageId&&valid(r.requirement_id));
   root.replaceChildren(header(ctx.languageId?"Certificados · "+ctx.languageName:"Meus certificados emitidos",ctx.languageId?"Confira seus requisitos e conquistas neste idioma.":"Acesse os documentos que você já conquistou, mesmo se o curso não estiver mais liberado."),demo(ctx));
   if(ctx.languageId){
     const list=el("div","certificate-grid");
     for(const r of requirements){
       const hasIssued=issued.some(x=>x.requirement_id===r.requirement_id)||valid(r.certificate_id);
       if(hasIssued)continue;
       const eligible=r.is_enabled===true&&r.is_eligible===true;
       const card=el("article","activity certificate-card"),top=el("div","certificate-top");
       top.append(el("span","eyebrow",r.certificate_code||"Conclusão"),el("span","status-chip"+(eligible?" available":""),eligible?"Disponível":r.is_enabled===true?"Em progresso":"Em preparação"));
       card.append(top,el("h3","",r.certificate_title||"Certificado"),el("p","",qty(r.completed_lessons)+" de "+qty(r.required_lessons)+" aulas exigidas"),el("p","muted","Carga curricular: "+duration(r.workload_minutes)));
       if(Number(r.required_lessons)>0){const p=el("progress","certificate-progress");p.max=Number(r.required_lessons);p.value=Math.min(p.max,Math.max(0,Number(r.completed_lessons)||0));p.setAttribute("aria-label","Aulas exigidas concluídas");card.append(p);}
       if(eligible){
         const msg=el("p","muted");msg.setAttribute("role","status");
         const b=btn("Emitir certificado",async()=>{
           if(b.disabled||!ctx.active()||ctx.busy())return;b.disabled=true;msg.textContent="Validando requisitos no servidor…";
           try{
             await ctx.write("issue_my_certificate",{p_requirement_id:r.requirement_id});
             if(ctx.active())await student(root,ctx);
           }catch{if(ctx.active())msg.textContent="Não foi possível confirmar a emissão. Atualize para verificar antes de tentar novamente.";}
           finally{b.disabled=false;}
         },"primary");card.append(b,msg);
       }else card.append(el("p","muted",r.is_enabled===true?"Conclua os requisitos definidos pela escola.":"Aguarde a configuração dos requisitos pela escola."));
       list.append(card);
     }
     if(list.children.length)root.append(header("Requisitos de conclusão","A emissão depende exclusivamente da validação do Supabase."),list);
     else if(!issued.length)root.append(empty(requirements.some(r=>valid(r.certificate_id))?"Há um registro de emissão. Confira novamente o acervo de documentos.":"Nenhum certificado configurado neste idioma."));
   }
   root.append(header("Documentos emitidos","Confira a validade antes de compartilhar."));
   if(!issued.length)root.append(empty("Nenhum certificado emitido."));
   else{const grid=el("div","certificate-grid");for(const r of issued)grid.append(issuedCard(r,ctx));root.append(grid);}
 }catch{if(ctx.active())root.replaceChildren(header("Certificados","Não foi possível consultar os registros."),btn("Tentar novamente",()=>student(root,ctx),"primary"));}
 finally{if(ctx.active())root.setAttribute("aria-busy","false");}
}
function admin(root,ctx){
 const {select,heading,panel,metric,filters,info,table,badge}=ctx;
 const pick=select([["all","Todos os idiomas"],...ctx.languages.map(l=>[l.id,l.name])],"Idioma"),status=select([["all","Todos os status"],["valid","Válidos"],["revoked","Revogados"]],"Status");
 pick.value=ctx.selected||"all";status.value="all";
 const search=el("input");search.type="search";search.placeholder="Buscar aluno, certificado ou código";search.setAttribute("aria-label",search.placeholder);
 const display=el("div");
 root.append(heading("Certificados","Gerencie os documentos já emitidos, por idioma."),demo(ctx),info("Os requisitos pedagógicos permanecem protegidos e são cadastrados pelo SQL Editor confiável. Revogar um certificado não desfaz o histórico de aulas."),filters(pick,status,search),display);
 let generation=0,records=[],requirements=[],fetching=false,loadedScope=null;
 function draw(){
   if(!ctx.active()||fetching||pick.value!==loadedScope)return;
   const g=generation,scope=loadedScope;
   const q=search.value.trim().toLocaleLowerCase("pt-BR");
   const filtered=records.filter(r=>(status.value==="all"||(status.value==="revoked")===r.is_revoked)&&[r.student_name,r.certificate_title,r.language_name,r.verification_code,r.certificate_code].join(" ").toLocaleLowerCase("pt-BR").includes(q));
   display.replaceChildren(metric([["Requisitos",requirements.length],["Emitidos",records.length],["Válidos",records.filter(r=>r.is_revoked===false).length],["Revogados",records.filter(r=>r.is_revoked===true).length]]));
   display.append(heading("Requisitos pedagógicos","Somente consulta."));
   display.append(requirements.length?table(["Idioma","Título","Aulas","Carga curricular","Estado"],requirements.map(r=>[ctx.languages.find(l=>l.id===r.language_id)?.name||"Idioma",r.title,r.required_lessons,duration(r.workload_minutes),badge(r.is_enabled?"active":"inactive",r.is_enabled?"Habilitado":"Desabilitado")])):empty("Nenhum requisito configurado."));
   display.append(heading("Certificados emitidos",filtered.length+" registro(s) no filtro"));
   if(!filtered.length)display.append(empty("Nenhum certificado encontrado."));
   else{const grid=el("div","admin-grid");for(const r of filtered)grid.append(issuedCard(r,{...ctx,active:()=>ctx.active()&&g===generation&&pick.value===scope},true,async()=>{await load();if(ctx.active())ctx.notice("Certificado revogado.");}));display.append(grid);}
 }
 async function load(){
   if(!ctx.active()||ctx.busy())return;
   const g=++generation,requested=pick.value,scope=requested==="all"?{}:{language_id:requested};fetching=true;
   display.replaceChildren(el("p","loading","Consultando registros…"));
   try{
     const [rs,cs]=await Promise.all([ctx.rows("certificate_requirements","id,language_id,code,title,required_lessons,workload_minutes,is_enabled",scope),ctx.rows("certificates",cols,scope)]);
     if(!ctx.active()||g!==generation)return;
     requirements=rs.filter(r=>!scope.language_id||r.language_id===scope.language_id);
     records=cs.filter(r=>valid(r.id)&&(!scope.language_id||r.language_id===scope.language_id)).sort((a,b)=>String(b.issued_at).localeCompare(String(a.issued_at)));
     loadedScope=requested;fetching=false;draw();
   }catch{if(ctx.active()&&g===generation){fetching=false;loadedScope=null;display.replaceChildren(empty("Não foi possível consultar os certificados."),btn("Tentar novamente",load));}}
 }
 pick.addEventListener("change",()=>{if(ctx.busy()){pick.value=loadedScope||"all";return;}load();});status.addEventListener("change",()=>{if(!ctx.busy())draw();});search.addEventListener("input",()=>{if(!ctx.busy())draw();});load();
}
window.WyomingGlobalCertificates=Object.freeze({student,admin});
})();
