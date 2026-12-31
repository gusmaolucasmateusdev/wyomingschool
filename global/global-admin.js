/* Wyoming School V2 — Etapa 19. Painel administrativo, protegido por RLS e RPCs.
 * Nenhuma service_role, senha, papel admin ou liberação é criada no cliente. */
(() => {
"use strict";
const A=window.WyomingAccount,$=id=>document.getElementById(id),root=$("admin-view");
const el=(tag,cls,txt)=>A.node(tag,cls,txt);
const titles={overview:"Visão geral",students:"Alunos",enrollments:"Matrículas e acessos",plans:"Planos comerciais",languages:"Idiomas",courses:"Cursos e conteúdo",assessments:"Avaliações",certificates:"Certificados",audit:"Auditoria"};
const nav=[...document.querySelectorAll("[data-view]")];
let account=null,state=null,view="overview",generation=0,loading=false,writing=false;
const money=(n,c="BRL")=>Number.isSafeInteger(Number(n))&&Number(n)>=0&&c==="BRL"?new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(Number(n)/100):"—";
const date=v=>v&&Number.isFinite(new Date(v).getTime())?new Date(v).toLocaleString("pt-BR",{timeZone:"America/Belem",dateStyle:"short",timeStyle:"short"}):"—";
const statusText={...A.STATUS,available:"Disponível",coming_soon:"Em breve",revoked:"Revogado",expired:"Expirado",inactive:"Inativo",suspended:"Suspenso"};
function badge(value,label){return el("span","admin-status "+(["active","available","published","valid"].includes(value)?"good":value==="pending"||value==="coming_soon"?"wait":["blocked","cancelled","refunded","revoked"].includes(value)?"bad":""),label||statusText[value]||String(value||"Indefinido"));}
const btn=(text,fn,cls="outline")=>{const b=el("button",cls,text);b.type="button";b.addEventListener("click",fn);return b;};
const info=(txt,warn=false)=>el("p","admin-note"+(warn?" warn":""),txt);
function heading(title,desc,action){const h=el("div","admin-heading"),t=el("div");t.append(el("h2","",title));if(desc)t.append(el("p","",desc));h.append(t);if(action)h.append(action);return h;}
function panel(title,...children){const p=el("article","admin-panel");if(title)p.append(el("h3","",title));p.append(...children);return p;}
function actions(...xs){const n=el("div","admin-actions");n.append(...xs);return n;}
function empty(msg){return el("p","empty",msg);}
function notice(txt="",error=false){const n=$("notice");n.hidden=!txt;n.textContent=txt;n.className="notice"+(error?" error":"");n.setAttribute("role",error?"alert":"status");}
function busyUI(on){root.setAttribute("aria-busy",String(on));}
function wait(txt){busyUI(true);root.replaceChildren(el("p","loading",txt));}
function table(headers,rows){const w=el("div","admin-table-wrap"),t=el("table","admin-table"),h=el("thead"),r=el("tr");headers.forEach(v=>{const th=el("th","",v);th.scope="col";r.append(th);});h.append(r);t.append(h);const b=el("tbody");for(const row of rows){const tr=el("tr");for(const val of row){const td=el("td");if(val&&typeof val==="object"&&typeof val.tagName==="string")td.append(val);else td.textContent=val??"—";tr.append(td);}b.append(tr);}t.append(b);w.append(t);return w;}
function metric(entries){const g=el("div","admin-stats");for(const [label,value,detail] of entries){const x=el("article","admin-stat");x.append(el("small","",label),el("strong","",value));if(detail)x.append(el("p","",detail));g.append(x);}return g;}
function select(labels,label){const s=el("select");s.setAttribute("aria-label",label);for(const [v,t] of labels){const o=el("option","",t);o.value=String(v);s.append(o);}return s;}
function input(label,value="",type="text",wide=false){const l=el("label","admin-field"+(wide?" wide":""));l.append(el("span","",label));const i=el(type==="textarea"?"textarea":"input");if(type!=="textarea")i.type=type;i.value=value??"";l.append(i);return {label:l,control:i};}
function selectField(label,values,value){const l=el("label","admin-field");l.append(el("span","",label));const control=select(values,label);control.value=value;l.append(control);return {label:l,control};}
function checkbox(label,value){const l=el("label","admin-check"),i=el("input");i.type="checkbox";i.checked=value===true;l.append(i,el("span","",label));return {label:l,control:i};}
function normalize(s){return String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();}
function person(id){return state.profiles.find(p=>p.id===id);}
function studentName(id){return person(id)?.full_name?.trim()||"Aluno sem nome";}
function languageName(id){return state.languages.find(l=>l.id===id)?.name||"Idioma não localizado";}
function linkedPlan(id){return state.planLinks.filter(l=>l.plan_id===id).map(l=>l.language_id);}
function bought(id){return state.enrollmentLinks.filter(l=>l.enrollment_id===id).map(l=>l.language_id);}
function enrolledAccess(id){return state.access.filter(a=>a.enrollment_id===id);}
function currencyInput(str){const s=String(str).trim().replace(",",".");if(!/^\d+(\.\d{1,2})?$/.test(s))throw Error("Informe um valor em reais com até duas casas decimais.");const [a,b=""]=s.split(".");const c=Number(a)*100+Number(b.padEnd(2,"0"));if(!Number.isSafeInteger(c)||c<=0||c>2147483647)throw Error("Informe um valor positivo válido.");return c;}
const rpc=(name,args={})=>A.read(A.db().rpc(name,args));
async function rows(tableName,columns,filters={},orderBy=["id"]){
 const result=[];const size=250;
 for(let offset=0;;offset+=size){
   let q=A.db().from(tableName).select(columns);
   for(const [k,v] of Object.entries(filters))q=q.eq(k,v);
   for(const col of orderBy)q=q.order(col,{ascending:true});
   const page=await A.read(q.range(offset,offset+size-1));
   if(!Array.isArray(page))throw Error("invalid_table_response");
   result.push(...page);if(page.length<size)return result;
 }
}
async function verifyAdmin(){if(!account||await rpc("is_admin")!==true)throw Error("Administrator access required");}
async function mutate(fn){
 if(!account||writing||loading)throw Error("operation_in_progress");
 writing=true;
 try{await verifyAdmin();return await fn();}finally{writing=false;}
}
async function saveRow(name,payload,id,scope={}){
 let q=id?A.db().from(name).update(payload).eq("id",id):A.db().from(name).insert(payload);
 if(id)for(const [k,v] of Object.entries(scope))q=q.eq(k,v);
 const saved=await A.read(q.select("id").single());
 if(!A.validId(saved?.id)||(id&&saved.id!==id))throw Error("invalid_saved_row");return saved.id;
}
const fields={
 profiles:"id,full_name,phone,role,created_at",
 enrollments:"id,user_id,plan_id,plan_name,amount_cents,currency,status,payment_method,includes_future_languages,created_at,paid_at,approved_at",
 languages:"id,code,slug,name,native_name,description,locale,flag_emoji,cover_url,position,status,is_visible,planned_lessons",
 plans:"id,code,name,description,plan_type,amount_cents,currency,includes_future_languages,is_active,is_visible,position",
 access:"id,user_id,language_id,enrollment_id,status,granted_at,expires_at,revoked_at,revocation_reason"
};
async function snapshot(){
 const [profiles,enrollments,languages,plans,planLinks,enrollmentLinks,access]=await Promise.all([
   rows("profiles",fields.profiles),rows("enrollments",fields.enrollments),rows("course_languages",fields.languages,{},["position","id"]),
   rows("access_plans",fields.plans,{},["position","id"]),rows("plan_languages","plan_id,language_id",{},["plan_id","language_id"]),
   rows("enrollment_languages","enrollment_id,language_id",{},["enrollment_id","language_id"]),rows("user_language_access",fields.access)
 ]);
 enrollments.sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
 return {profiles,enrollments,languages,plans,planLinks,enrollmentLinks,access};
}
async function load(next=view,message=""){
 if(loading||writing)return;loading=true;++generation;notice();wait("Consultando dados administrativos…");
 try{await verifyAdmin();state=await snapshot();busyUI(false);loading=false;openView(next);if(message)notice(message);}
 catch{state=null;busyUI(false);root.replaceChildren(panel("Não foi possível carregar",info("Confira sua autorização, conexão e permissões do projeto Wyoming School V2.",true),btn("Tentar novamente",()=>load(next),"primary")));}finally{loading=false;}
}
async function change(fn,message,next=view,confirmText=null){
 if(loading||writing||!account)return;
 if(confirmText&&!window.confirm(confirmText))return;
 notice("Processando operação…");
 try{await mutate(fn);await load(next,message);}
 catch(e){notice(e?.message==="Publique pelo menos uma aula antes de disponibilizar o idioma."?e.message:"Não foi possível concluir. O banco não confirmou a operação. Atualize antes de tentar novamente.",true);}
}
function overview(){
 const studentCount=state.profiles.filter(p=>p.role==="student").length,active=state.enrollments.filter(e=>e.status==="active"),pending=state.enrollments.filter(e=>e.status==="pending");
 const paidActive=active.reduce((s,e)=>s+(e.currency==="BRL"&&Number.isSafeInteger(Number(e.amount_cents))?Number(e.amount_cents):0),0);
 const hero=el("div","admin-hero"),copy=el("div");
 copy.append(el("p","eyebrow","CENTRAL ADMINISTRATIVA"),el("h2","","Olá, "+(account.profile.full_name?.trim().split(/\s+/)[0]||"administrador")+"!"),el("p","","Gerencie a escola e acompanhe os resultados de todos os idiomas em um só lugar."));
 hero.append(copy,btn("Ver matrículas",()=>openView("enrollments"),"outline"));root.append(hero,
 metric([["Alunos cadastrados",studentCount,"Contas com perfil de estudante"],["Matrículas ativas",active.length,"Contratos ativos"],["Aguardando pagamento",pending.length],["Valor das matrículas ativas",money(paidActive),"Não é saldo bancário ou faturamento líquido"]]),
 heading("Idiomas","Estado atual do catálogo",btn("Gerenciar idiomas",()=>openView("languages"))));
 const grid=el("div","admin-grid");
 for(const l of state.languages){const card=el("article","admin-record"),top=el("div","admin-record-head");top.append(el("h3","",(l.flag_emoji||"🌐")+" "+l.name),badge(l.status));const users=new Set(state.access.filter(a=>a.language_id===l.id&&a.status==="active"&&(!a.expires_at||new Date(a.expires_at)>new Date())&&state.enrollments.some(e=>e.id===a.enrollment_id&&e.status==="active")).map(a=>a.user_id));card.append(top,el("p","muted",users.size+" aluno(s) com concessão ativa · "+(l.is_visible?"Visível":"Oculto")),btn("Abrir curso",()=>openView("courses",l.id)));grid.append(card);}
 root.append(grid,heading("Matrículas recentes",null,btn("Ver todas",()=>openView("enrollments"))));
 const recent=state.enrollments.slice(0,6);root.append(recent.length?table(["Aluno","Plano","Valor","Status","Data"],recent.map(e=>[studentName(e.user_id),e.plan_name,money(e.amount_cents,e.currency),badge(e.status),date(e.created_at)])):empty("Nenhuma matrícula registrada."));
}
function filterBar(...xs){const b=el("div","admin-filters");b.append(...xs);return b;}
function students(){
 root.append(heading("Alunos","Consulte cada conta, suas matrículas e os acessos por idioma."));
 const search=el("input");search.type="search";search.placeholder="Buscar nome, WhatsApp ou ID";search.setAttribute("aria-label",search.placeholder);
 const lang=select([["all","Todos os idiomas"],...state.languages.map(l=>[l.id,l.name])],"Idioma concedido");lang.value="all";
 const list=el("div");root.append(filterBar(search,lang),list);
 function draw(){const q=normalize(search.value);const data=state.profiles.filter(p=>p.role==="student").filter(p=>normalize([p.full_name,p.phone,p.id].join(" ")).includes(q)&&(lang.value==="all"||state.access.some(a=>a.user_id===p.id&&a.language_id===lang.value)));
 list.replaceChildren(el("p","muted",data.length+" aluno(s)"));
 if(!data.length){list.append(empty("Nenhum aluno encontrado."));return;}
 list.append(table(["Aluno","WhatsApp","Cadastro","Matrículas","Ação"],data.map(p=>{const n=el("div");n.append(el("strong","",p.full_name||"Sem nome"),el("small","muted",p.id.slice(0,8)));const e=state.enrollments.filter(e=>e.user_id===p.id);return [n,p.phone||"—",date(p.created_at),e.length?e.length+" total · "+e.filter(x=>x.status==="active").length+" ativa(s)":"Sem matrícula",btn("Ver detalhes",()=>studentDetail(p.id))];}))); }
 search.addEventListener("input",draw);lang.addEventListener("change",draw);draw();
}
function studentDetail(id){
 if(!account||writing||!A.validId(id))return;const p=person(id);if(!p||p.role!=="student")return;
 root.replaceChildren(heading(p.full_name||"Aluno sem nome",p.phone||"Telefone não informado",btn("Voltar aos alunos",()=>openView("students"))),panel(null,el("p","muted","Conta: "+p.id),el("p","","Cadastro: "+date(p.created_at))));
 const e=state.enrollments.filter(e=>e.user_id===id);root.append(heading("Matrículas",null));if(!e.length)root.append(empty("Este aluno ainda não possui matrícula."));else for(const row of e)root.append(enrollmentCard(row,"students"));
}
function enrollmentCard(e,returnView="enrollments"){
 const card=el("article","admin-record"),top=el("div","admin-record-head");
 top.append(el("h3","",studentName(e.user_id)),badge(e.status));card.append(top,el("strong","",e.plan_name||"Plano"),el("p","admin-money",money(e.amount_cents,e.currency)),el("p","muted","Matrícula "+e.id.slice(0,8)+" · "+date(e.created_at)));
 if(e.paid_at)card.append(el("p","muted","Pagamento registrado: "+date(e.paid_at)));
 const ids=bought(e.id);
 card.append(el("p","","Idiomas contratados: "+(ids.length?ids.map(languageName).join(", "):"Nenhum vínculo registrado")));
 if(e.includes_future_languages===true)card.append(el("p","muted","Inclui futuros idiomas conforme o contrato."));
 const accessRows=enrolledAccess(e.id);
 if(accessRows.length){const details=el("details","admin-section");details.append(el("summary","","Acessos por idioma · "+accessRows.length));for(const a of accessRows){const line=el("div","admin-line"),text=el("div");text.append(el("strong","",languageName(a.language_id)),badge(a.status));if(a.expires_at)text.append(el("p","muted","Expira em "+date(a.expires_at)));if(a.status==="revoked"&&a.revocation_reason)text.append(el("p","muted",a.revocation_reason));line.append(text);if(e.status==="active"&&a.status==="active")line.append(btn("Revogar",()=>revokeAccess(a,e,returnView),"outline admin-danger"));if(e.status==="active"&&a.status==="revoked")line.append(btn("Restaurar",()=>change(()=>rpc("restore_language_access",{p_access_id:a.id}),"Acesso restaurado.",returnView,"Restaurar este vínculo de "+languageName(a.language_id)+"?")));details.append(line);}card.append(details);}
 const b=actions();
 if(e.status==="pending")b.append(btn("Aprovar pagamento",()=>enrollmentAction(e,"approve",returnView),"primary"));
 if(e.status==="active")b.append(btn("Bloquear matrícula",()=>enrollmentAction(e,"block",returnView),"outline admin-danger"));
 if(e.status==="blocked")b.append(btn("Reativar",()=>enrollmentAction(e,"reactivate",returnView),"primary"));
 if(["pending","active","blocked"].includes(e.status))b.append(btn("Cancelar",()=>enrollmentAction(e,"cancel",returnView),"outline admin-danger"));
 if(["active","blocked"].includes(e.status)&&e.paid_at)b.append(btn("Registrar reembolso",()=>enrollmentAction(e,"refund",returnView),"outline admin-danger"));
 if(b.children.length)card.append(b);return card;
}
function enrollmentAction(e,action,next){
 if(!state.enrollments.some(x=>x.id===e.id&&x.status===e.status)||!A.validId(e.id))return;
 const conf={approve:["approve_enrollment","Confirma que recebeu o pagamento de "+money(e.amount_cents,e.currency)+" de "+studentName(e.user_id)+"? Esta ação concede os acessos contratados.","Pagamento aprovado e acessos atualizados."],block:["block_enrollment","Bloquear esta matrícula? Outros planos ativos do mesmo aluno poderão continuar concedendo acesso.","Matrícula bloqueada."],reactivate:["reactivate_enrollment","Reativar esta matrícula conforme as regras do banco?","Matrícula reativada."],cancel:["cancel_enrollment","Cancelar esta matrícula sem registrar reembolso?","Matrícula cancelada."],refund:["cancel_enrollment","Confirma que o reembolso já foi realizado fora da plataforma? Esta ação apenas registra o reembolso e cancela a matrícula; não movimenta dinheiro.","Reembolso registrado."]}[action];
 const args={p_enrollment_id:e.id};if(action==="cancel"||action==="refund")args.p_refunded=action==="refund";
 change(()=>rpc(conf[0],args),conf[2],next,conf[1]);
}
function revokeAccess(a,e,next){
 if(!A.validId(a.id)||a.enrollment_id!==e.id||a.status!=="active"||writing)return;
 const reason=window.prompt("Informe o motivo da revogação do acesso a "+languageName(a.language_id)+".");
 if(reason==null||!reason.trim())return;
 change(()=>rpc("revoke_language_access",{p_access_id:a.id,p_reason:reason.trim()}),"Vínculo de acesso revogado.",next,"Revogar este vínculo? Outro contrato ativo pode continuar concedendo acesso ao idioma.");
}
function enrollments(){
 root.append(heading("Matrículas e acessos","Aprovação manual de pagamentos e gerenciamento individual de cada contrato."));
 const search=el("input");search.type="search";search.placeholder="Buscar aluno, plano ou ID";search.setAttribute("aria-label",search.placeholder);
 const filter=select([["all","Todos os status"],...Object.entries(A.STATUS)],"Status");filter.value="all";
 const lang=select([["all","Todos os idiomas"],...state.languages.map(l=>[l.id,l.name])],"Idioma");lang.value="all";
 const list=el("div","admin-grid");root.append(filterBar(search,filter,lang),list);
 function draw(){list.replaceChildren();const q=normalize(search.value),data=state.enrollments.filter(e=>(filter.value==="all"||filter.value===e.status)&&(lang.value==="all"||bought(e.id).includes(lang.value)||enrolledAccess(e.id).some(a=>a.language_id===lang.value))&&normalize([studentName(e.user_id),person(e.user_id)?.phone,e.id,e.plan_name].join(" ")).includes(q));if(!data.length)list.append(empty("Nenhuma matrícula encontrada."));else data.forEach(e=>list.append(enrollmentCard(e)));}
 for(const x of [search,filter,lang])x.addEventListener(x===search?"input":"change",draw);draw();
}
function languages(){
 root.append(heading("Idiomas","Controle o catálogo e os lançamentos sem misturar a estrutura dos cursos.",btn("Novo idioma",()=>editLanguage(null),"primary")));
 const grid=el("div","admin-grid");
 for(const l of state.languages){const c=el("article","admin-record"),head=el("div","admin-record-head");head.append(el("h3","",(l.flag_emoji||"🌐")+" "+l.name),badge(l.status));c.append(head,el("p","muted",l.native_name+" · "+l.locale+" · "+(l.is_visible?"Visível":"Oculto")),el("p","",l.description||"Sem descrição."),el("p","muted","Aulas planejadas: "+(l.planned_lessons??"A definir")),actions(btn("Editar",()=>editLanguage(l)),btn("Conteúdo",()=>openView("courses",l.id),"primary")));grid.append(c);}
 root.append(grid,heading("Combo e futuros idiomas","A concessão de novos cursos aos combos é tratada pelas regras do banco."),panel(null,info("A sincronização só acrescenta acessos futuros ausentes de matrículas ativas elegíveis. Não deve restaurar acessos revogados."),btn("Sincronizar acessos futuros",()=>change(()=>rpc("admin_sync_future_language_access"),"Sincronização concluída.","languages","Reconciliar os acessos a futuros idiomas?"))));
}
function editLanguage(l){
 if(writing)return;root.replaceChildren(heading(l?"Editar "+l.name:"Novo idioma","Identificadores e localidade devem corresponder ao curso.",btn("Voltar",()=>openView("languages"))));
 const form=el("form","admin-panel admin-form"),grid=el("div","admin-fields"),f={};
 for(const [k,label,type,val,wide] of [["code","Código (ex.: es)","text",l?.code],["slug","Endereço interno (slug)","text",l?.slug],["name","Nome em português","text",l?.name],["native_name","Nome no idioma","text",l?.native_name],["locale","Localidade de áudio (ex.: es-ES)","text",l?.locale],["flag_emoji","Bandeira","text",l?.flag_emoji],["position","Posição no catálogo","number",l?.position??state.languages.reduce((m,x)=>Math.max(m,Number(x.position)),0)+1],["planned_lessons","Total planejado (opcional)","number",l?.planned_lessons],["description","Descrição","textarea",l?.description,true]]){
  const field=input(label,val,type,wide);f[k]=field.control;grid.append(field.label);if(l&&["code","slug"].includes(k))field.control.disabled=true;if(["code","slug","name","native_name","locale","position"].includes(k))field.control.required=true;if(type==="number"){field.control.min=1;field.control.step=1;}
 }
 const statuses=[["coming_soon","Em breve"],["available","Disponível"]];if(l&&!statuses.some(a=>a[0]===l.status))statuses.push([l.status,l.status]);
 const st=selectField("Situação",statuses,l?.status||"coming_soon"),visible=checkbox("Exibir no catálogo",l?.is_visible??false);
 if(!l)st.control.disabled=true;grid.append(st.label,visible.label);form.append(grid,info("Liberar um idioma pode conceder acesso automático aos combos ativos. Novos idiomas são criados como Em breve; novos planos e vínculos comerciais devem ser cadastrados separadamente."));
 const submit=el("button","primary","Salvar idioma");submit.type="submit";form.append(actions(submit,btn("Cancelar",()=>openView("languages"))));root.append(form);
 form.addEventListener("submit",async e=>{e.preventDefault();if(writing)return;
  const v=k=>String(f[k].value).trim(),pos=Number(v("position")),planned=v("planned_lessons")?Number(v("planned_lessons")):null;
  if(!v("name")||!v("native_name")||!/^([A-Za-z]{2,3})(-[A-Za-z0-9]{2,8})*$/.test(v("locale"))||!Number.isSafeInteger(pos)||pos<1||(planned!==null&&(!Number.isSafeInteger(planned)||planned<1))){notice("Revise os campos obrigatórios e números.",true);return;}
  const payload={name:v("name"),native_name:v("native_name"),locale:v("locale"),flag_emoji:v("flag_emoji")||null,description:v("description")||null,position:pos,planned_lessons:planned,status:l?st.control.value:"coming_soon",is_visible:visible.control.checked};
  if(!l){if(!/^[a-z]{2,3}$/.test(v("code"))||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v("slug"))){notice("Código e slug devem conter letras minúsculas; slug pode conter hífen.",true);return;}payload.code=v("code");payload.slug=v("slug");}
  if(l&&l.status!==payload.status&&!window.confirm("Alterar o status de "+l.name+" para "+payload.status+"?"))return;
  await change(async()=>{
    if(l&&l.status!==payload.status&&payload.status==="available"){
      const published=await A.read(A.db().from("course_lessons").select("id").eq("language_id",l.id).eq("is_published",true).limit(1));
      if(!published?.length)throw Error("Publique pelo menos uma aula antes de disponibilizar o idioma.");
    }
    return saveRow("course_languages",payload,l?.id);
  },"Idioma salvo.","languages");
 });
}
function plans(){
 root.append(heading("Planos comerciais","Os valores são apresentados em reais. O histórico de cada matrícula mantém seu preço contratado."));
 if(window.WyomingPayment?.enabled!==true)root.append(info("Pagamento Pix ainda está desabilitado para testes. Nenhum novo plano pode ser aberto por este painel enquanto a configuração de pagamento estiver desativada.",true));
 const grid=el("div","admin-grid");for(const p of state.plans){const c=el("article","admin-record"),h=el("div","admin-record-head");h.append(el("h3","",p.name),badge(p.is_active&&p.is_visible?"active":"inactive",p.is_active&&p.is_visible?"À venda":"Fechado"));c.append(h,el("p","admin-money",money(p.amount_cents,p.currency)),el("p","muted",(p.plan_type==="single"?"Individual":"Combo")+(p.includes_future_languages?" · Inclui futuros idiomas":"")),el("p","",linkedPlan(p.id).map(languageName).join(", ")||"Sem vínculos"),el("p","muted",p.description||""));const b=actions(btn("Editar preço e descrição",()=>editPlan(p)));if(p.is_active||p.is_visible)b.append(btn("Pausar vendas",()=>change(()=>saveRow("access_plans",{is_active:false,is_visible:false},p.id),"Vendas pausadas.","plans","Pausar novas matrículas deste plano?"),"outline admin-danger"));else{const open=btn("Abrir vendas",()=>activatePlan(p),"primary");open.disabled=!planReady(p);b.append(open);if(open.disabled)c.append(el("p","muted","Aguardando idioma disponível e configuração de pagamento."));}c.append(b);grid.append(c);}root.append(grid,info("A composição de planos e o benefício de idiomas futuros não são alterados pelo painel. Use SQL confiável para cadastrar novos planos e vínculos comerciais."));
}
function planReady(p){const ids=linkedPlan(p.id);const available=ids.filter(id=>state.languages.some(l=>l.id===id&&l.status==="available"&&l.is_visible));const cfg=window.WyomingPayment;return cfg?.enabled===true&&!!cfg.pixKey?.trim()&&!!cfg.recipient?.trim()&&!!cfg.bank?.trim()&&/^\d{10,15}$/.test(String(cfg.whatsapp))&&(p.plan_type==="single"?ids.length===1&&available.length===1:available.length>0);}
function activatePlan(p){if(!planReady(p))return;change(()=>saveRow("access_plans",{is_active:true,is_visible:true},p.id),"Vendas abertas.","plans","Abrir novas matrículas de "+p.name+" por "+money(p.amount_cents,p.currency)+"? Confira os dados Pix e os conteúdos do curso antes de confirmar.");}
function editPlan(p){
 if(writing)return;root.replaceChildren(heading("Editar plano","As matrículas anteriores não terão seus valores alterados.",btn("Voltar",()=>openView("plans"))));const form=el("form","admin-panel admin-form"),name=input("Nome",p.name),description=input("Descrição",p.description,"textarea",true),price=input("Preço em reais (ex.: 149,00)",(Number(p.amount_cents)/100).toFixed(2).replace(".",","));name.control.required=true;price.control.required=true;const submit=el("button","primary","Salvar plano");submit.type="submit";form.append(name.label,description.label,price.label,info("Idiomas: "+linkedPlan(p.id).map(languageName).join(", ")),actions(submit,btn("Cancelar",()=>openView("plans"))));root.append(form);
 form.addEventListener("submit",async e=>{e.preventDefault();if(writing)return;let amount;try{amount=currencyInput(price.control.value);if(!name.control.value.trim())throw Error("Informe o nome do plano.");}catch(err){notice(err.message,true);return;}await change(()=>saveRow("access_plans",{name:name.control.value.trim(),description:description.control.value.trim()||null,amount_cents:amount},p.id),"Plano atualizado.","plans",p.is_active?"O plano está ativo. Confirmar novo preço para futuras matrículas?":null);});
}
async function academicView(selected,ticket){
 const pick=select([["","Selecione um idioma"],...state.languages.map(l=>[l.id,l.name])],"Idioma");pick.value=selected||state.languages[0]?.id||"";
 const display=el("div");root.append(heading("Avaliações","Acompanhe a configuração das avaliações por idioma. Escrita somente pelo SQL Editor confiável."),filterBar(pick),display);
 let local=0;
 async function draw(){const id=pick.value,g=++local;display.replaceChildren(el("p","loading","Carregando…"));if(!A.validId(id)){display.replaceChildren(empty("Selecione um idioma."));return;}
 try{const result=await rows("phase_assessments","id,code,title,description,first_lesson_number,final_lesson_number,required_questions,passing_score,is_published",{language_id:id});
 if(ticket!==generation||g!==local)return;display.replaceChildren(result.length?table(["Avaliação","Aulas","Questões","Nota mínima","Estado"],result.map(r=>[r.title,r.first_lesson_number+"–"+r.final_lesson_number,r.required_questions,r.passing_score+"%",badge(r.is_published?"published":"inactive",r.is_published?"Publicada":"Rascunho")])):empty("Nenhuma avaliação registrada neste idioma."));
 }catch{if(ticket===generation&&g===local)display.replaceChildren(empty("Não foi possível consultar. Atualize o painel."));}}
 pick.addEventListener("change",draw);draw();
}
function audit(ticket){
 root.append(heading("Auditoria","Histórico de operações registradas pelo banco. Não permite edição nem exclusão."));
 const entity=select([["","Todas as entidades"],...["enrollments","user_language_access","access_plans","plan_languages","enrollment_languages","course_languages","course_lessons","phase_assessments","certificate_requirements","certificates","profiles"].map(x=>[x,x])],"Entidade");entity.value="";
 const act=select([["","Todas as operações"],["insert","Criação"],["update","Alteração"],["delete","Exclusão"]],"Operação");act.value="";
 const body=el("div");root.append(filterBar(entity,act),body);let offset=0,local=0;const limit=50;
 async function draw(){let t=++local;body.replaceChildren(el("p","loading","Consultando a auditoria…"));try{const r=await rpc("admin_get_audit_logs",{p_entity_type:entity.value||null,p_entity_id:null,p_action:act.value||null,p_limit:limit,p_offset:offset});if(ticket!==generation||t!==local)return;if(!Array.isArray(r?.items))throw Error("invalid_audit_response");body.replaceChildren();if(!r.items.length)body.append(empty("Nenhum registro encontrado."));else body.append(table(["Data","Entidade","Ação","Responsável","Alteração"],r.items.map(a=>{const d=el("details");d.append(el("summary","","Ver detalhes"),el("p","muted","ID: "+a.entity_id),el("pre","admin-json",JSON.stringify({antes:a.old_values,depois:a.new_values},null,2)));return [date(a.created_at),a.entity_type,badge(a.action,({insert:"Criação",update:"Alteração",delete:"Exclusão"})[a.action]),a.actor_role||"—",d];})));
 const page=el("div","admin-paging"),prev=btn("Anterior",()=>{offset=Math.max(0,offset-limit);draw();}),next=btn("Próxima",()=>{offset+=limit;draw();});prev.disabled=offset===0;next.disabled=offset+limit>=Number(r.total);page.append(prev,el("strong","",String(r.total)+" registro(s) · página "+(offset/limit+1)),next);body.append(page);}catch{if(ticket===generation&&t===local)body.replaceChildren(empty("Não foi possível consultar a auditoria."),btn("Tentar novamente",draw));}}
 for(const s of [entity,act])s.addEventListener("change",()=>{offset=0;draw();});draw();
}
function openView(name,selected=null){
 if(!account||!state||loading||writing||!Object.hasOwn(titles,name))return;view=name;const ticket=++generation;
 $("page-title").textContent=titles[name];for(const n of nav){let active=n.dataset.view===name;n.classList.toggle("active",active);if(active)n.setAttribute("aria-current","page");else n.removeAttribute("aria-current");}
 $("sidebar-navigation").classList.remove("open");$("menu-toggle").setAttribute("aria-expanded","false");notice();busyUI(false);root.replaceChildren();
 if(name==="overview")overview();else if(name==="students")students();else if(name==="enrollments")enrollments();else if(name==="languages")languages();else if(name==="plans")plans();
 else if(name==="courses")window.WyomingAdminCMS.render(root,{languages:state.languages,selected,active:()=>ticket===generation&&!!account,busy:()=>writing||loading,rows,rpc,mutate,saveRow,notice,el,btn,heading,panel,actions,empty,info,badge,input,selectField,select});
 else if(name==="assessments")academicView(selected,ticket);
 else if(name==="certificates")window.WyomingGlobalCertificates.admin(root,{languages:state.languages,selected,active:()=>ticket===generation&&!!account,busy:()=>writing||loading,rows,rpc,mutate,notice,select,heading,panel,metric,filters:filterBar,info,table,badge});
 else if(name==="audit")audit(ticket);
}
async function boot(){
 if(loading||writing)return;loading=true;account=null;state=null;++generation;$("admin-app").hidden=true;$("gate").hidden=false;$("retry-account").hidden=true;$("gate-message").textContent="Verificando sua autorização…";
 try{const user=await A.user();if(!user){A.go("acesso.html",{modo:"login"});return;}const profile=await A.profile(user);if(profile.role!=="admin"){A.go("aluno.html");return;}if(await rpc("is_admin")!==true)throw Error("access_denied");account={user,profile};$("admin-name").textContent=profile.full_name?.trim()||"Administrador";$("admin-avatar").textContent=($("admin-name").textContent[0]||"W").toUpperCase();$("gate").hidden=true;$("admin-app").hidden=false;loading=false;await load("overview");}
 catch{account=null;$("gate").hidden=false;$("admin-app").hidden=true;$("gate-message").textContent="Não foi possível verificar o acesso administrativo.";$("retry-account").hidden=false;}finally{loading=false;}
}
for(const n of nav)n.addEventListener("click",()=>openView(n.dataset.view));
$("refresh").addEventListener("click",()=>load(view));
$("retry-account").addEventListener("click",boot);
$("menu-toggle").addEventListener("click",()=>{const on=$("sidebar-navigation").classList.toggle("open");$("menu-toggle").setAttribute("aria-expanded",String(on));});
$("logout").addEventListener("click",async()=>{if(writing||loading)return;loading=true;++generation;try{await A.read(A.db().auth.signOut());account=null;state=null;$("admin-app").hidden=true;A.go("acesso.html",{modo:"login"});}catch{notice("Não foi possível sair. Tente novamente.",true);}finally{loading=false;}});
boot();
})();
