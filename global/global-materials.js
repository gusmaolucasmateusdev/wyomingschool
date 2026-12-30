/* Etapa 20 — Materiais privados, vinculados à aula.
 * O bucket e as RLS da etapa 12 são a fonte de autorização.
 * O navegador nunca torna um arquivo público. */
(() => {
"use strict";
const A=window.WyomingAccount,bucket="lesson-materials",MAX=52428800,TTL=300;
const types={pdf:"PDF",audio:"Áudio",video:"Vídeo",document:"Documento",link:"Link externo",other:"Outro"};
const mime={pdf:["application/pdf"],audio:["audio/mpeg","audio/mp4","audio/wav","audio/ogg"],video:["video/mp4","video/webm"],document:["application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document","text/plain"]};
const ext={"application/pdf":"pdf","audio/mpeg":"mp3","audio/mp4":"m4a","audio/wav":"wav","audio/ogg":"ogg","video/mp4":"mp4","video/webm":"webm","application/msword":"doc","application/vnd.openxmlformats-officedocument.wordprocessingml.document":"docx","text/plain":"txt"};
const columns="id,lesson_id,title,description,material_type,file_url,is_published,storage_path,created_at";
const el=(tag,cls,txt)=>A.node(tag,cls,txt);
const btn=(txt,fn,cls="outline")=>{const b=el("button",cls,txt);b.type="button";b.addEventListener("click",fn);return b;};
const read=A.read,valid=A.validId;
function https(value){const u=new URL(value);if(u.protocol!=="https:"||u.username||u.password)throw Error("Informe uma URL HTTPS válida, sem credenciais.");return u.href;}
function materialRows(rows,id,published=false){if(!Array.isArray(rows))throw Error("invalid_materials");return rows.filter(r=>valid(r.id)&&r.lesson_id===id&&(!published||r.is_published===true));}
async function list(lessonId,published){
 let query=A.db().from("lesson_materials").select(columns).eq("lesson_id",lessonId);
 if(published)query=query.eq("is_published",true);
 return materialRows(await read(query.order("created_at",{ascending:true})),lessonId,published);
}
async function fresh(row,lessonId,student){
 let q=A.db().from("lesson_materials").select(columns).eq("id",row.id).eq("lesson_id",lessonId);
 if(student)q=q.eq("is_published",true);
 const r=await read(q.single());if(r?.id!==row.id||r.lesson_id!==lessonId||(student&&r.is_published!==true))throw Error("material_unavailable");
 return r;
}
async function authorizeLesson(id,ctx){
 if(await ctx.rpc("can_access_lesson",{p_lesson_id:id})!==true)throw Error("access_denied");
}
function cardFor(row,lessonId,ctx,student){
 const card=el("article","material-card"),status=el("div","material-status");
 const baseActive=ctx.active;ctx={...ctx,active:()=>baseActive()&&card.isConnected};
 status.setAttribute("role","status");
 const title=el("div","material-title");title.append(el("span","material-icon",({pdf:"PDF",audio:"♪",video:"▶",document:"▤",link:"↗"})[row.material_type]||"▤"),el("div","material-label"));
 title.lastChild.append(el("small","muted",types[row.material_type]||"Material"),el("h4","",row.title||"Material"));
 card.append(title);
 if(row.description)card.append(el("p","muted",row.description));
 const button=btn("Preparar acesso",async()=>{
   if(button.disabled||!ctx.active())return;button.disabled=true;status.textContent="Verificando acesso…";
   try{
     if(student)await authorizeLesson(lessonId,ctx);
     if(!ctx.active())return;
     const r=await fresh(row,lessonId,student);if(!ctx.active())return;
     let url;
     if(r.storage_path){const signed=await read(A.db().storage.from(bucket).createSignedUrl(r.storage_path,TTL));url=https(signed?.signedUrl);}
     else url=https(r.file_url);
     if(!ctx.active())return;
     const a=el("a","primary","Abrir material ↗");a.href=url;a.target="_blank";a.rel="noopener noreferrer";
     status.replaceChildren(a,el("small","muted",r.storage_path?"Link temporário, válido por 5 minutos.":"Destino externo; sujeito às permissões do site de origem."));
     if(r.storage_path)setTimeout(()=>{if(ctx.active()&&a.parentElement===status)status.textContent="O link expirou. Prepare um novo acesso."},TTL*1000);
   }catch(e){if(ctx.active())status.textContent="Não foi possível acessar este material. Confira a conexão e as permissões.";}
   finally{button.disabled=false;}
 });
 card.append(button,status);return card;
}
function student(lesson,ctx){
 const details=el("details","learning-materials");
 details.append(el("summary","","Materiais de apoio"));
 const body=el("div","material-body"),load=btn("Consultar materiais",async()=>{
   if(load.disabled||!ctx.active()||!details.isConnected)return;
   load.disabled=true;const local={...ctx,active:()=>ctx.active()&&details.isConnected};
   body.replaceChildren(el("p","muted","Consultando materiais…"));
   try{
     if(lesson.can_access!==true||lesson.language_id!==ctx.language.language_id||!valid(lesson.lesson_id))throw Error("access_denied");
     await authorizeLesson(lesson.lesson_id,local);if(!local.active())return;
     const rows=await list(lesson.lesson_id,true);if(!local.active())return;
     body.replaceChildren();
     if(!rows.length)body.append(el("p","empty","Nenhum material complementar publicado nesta aula."));
     else for(const row of rows)body.append(cardFor(row,lesson.lesson_id,local,true));
   }catch{if(local.active())body.replaceChildren(el("p","muted","Não foi possível consultar os materiais."),load);}
   finally{load.disabled=false;}
 });
 body.append(el("p","muted","Arquivos e links disponibilizados pela escola para esta aula."),load);details.append(body);return details;
}
async function admin(root,lesson,language,ctx,back){
 if(!ctx.active()||lesson.language_id!==language.id||!valid(lesson.id))return;
 const {input,selectField,heading,panel,actions,info}=ctx;
 root.replaceChildren(heading("Materiais · Aula "+lesson.lesson_number,language.name+" — "+lesson.title,btn("Voltar às aulas",back)));
 const box=el("div","admin-panel"),status=el("p","muted"),display=el("div","admin-list"),form=el("form","admin-form");
 status.setAttribute("role","status");box.append(el("h3","","Materiais cadastrados"),status,display);root.append(box);
 const title=input("Título"),desc=input("Descrição","","textarea",true),type=selectField("Tipo",Object.entries(types).filter(([k])=>k!=="other"),"pdf"),file=input("Arquivo","","file"),url=input("Link HTTPS","","url",true);
 title.control.required=true;const save=el("button","primary","Salvar rascunho");save.type="submit";
 const resetButton=btn("Limpar formulário",reset);let editing=null,pending=false;
 const scope=()=>ctx.active()&&form.isConnected;
 function message(txt,err=false){if(scope()){status.textContent=txt;status.className=err?"notice error":"muted";}}
 function sync(){
   const isLink=type.control.value==="link";file.label.hidden=!!editing||isLink;url.label.hidden=!!editing||!isLink;
   file.control.required=!editing&&!isLink;url.control.required=!editing&&isLink;file.control.accept=(mime[type.control.value]||[]).join(",");
   type.control.disabled=!!editing;
 }
 function reset(){if(pending||ctx.busy())return;editing=null;form.reset();type.control.value="pdf";save.textContent="Salvar rascunho";sync();}
 function setBusy(on){pending=on;save.disabled=on;resetButton.disabled=on;}
 type.control.addEventListener("change",sync);
 const fields=el("div","admin-fields");fields.append(title.label,desc.label,type.label,file.label,url.label);
 form.append(fields,info("PDF, áudio, vídeo e documentos aceitos até 50 MiB. Os arquivos ficam no bucket privado. Links HTTPS externos não podem ter o acesso controlado pela Wyoming School depois de compartilhados."),actions(save,resetButton));
 root.append(panel("Adicionar ou editar material",form));sync();
 async function draw(){
   if(!scope())return;display.replaceChildren(el("p","loading","Consultando materiais…"));
   try{
     const rows=materialRows(await ctx.rows("lesson_materials",columns,{lesson_id:lesson.id},["created_at","id"]),lesson.id);
     if(!scope())return;display.replaceChildren();
     if(!rows.length)display.append(el("p","empty","Nenhum material cadastrado."));
     for(const r of rows){
       const c=cardFor(r,lesson.id,{...ctx,active:scope},false);
       c.append(el("p","muted",r.is_published?"Publicado":"Rascunho"));
       const edit=btn("Editar informações",()=>{if(pending||ctx.busy()||!scope())return;editing=r;title.control.value=r.title;desc.control.value=r.description||"";type.control.value=r.material_type;save.textContent="Salvar informações";sync();});
       const toggle=btn(r.is_published?"Ocultar":"Publicar",async()=>{
         if(pending||ctx.busy()||!scope())return;
         if(!window.confirm(r.is_published?"Ocultar este material de novos acessos? Links temporários já emitidos podem permanecer válidos até expirar.":"Publicar este material? O aluno precisará de acesso à aula."))return;
         setBusy(true);
         try{await ctx.mutate(()=>ctx.saveRow("lesson_materials",{is_published:!r.is_published},r.id,{lesson_id:lesson.id}));if(scope()){await draw();message("Visibilidade atualizada.");}}
         catch{message("Não foi possível confirmar a alteração. Atualize a lista.",true);}finally{setBusy(false);}
       });
       if(!r.is_published&&!lesson.is_published){toggle.disabled=true;c.append(el("p","muted","Publique a aula antes de publicar o material."));}
       c.append(actions(edit,toggle));display.append(c);
     }
   }catch{if(scope())display.replaceChildren(el("p","empty","Não foi possível consultar os materiais."),btn("Tentar novamente",draw));}
 }
 form.addEventListener("submit",async e=>{
   e.preventDefault();if(pending||ctx.busy()||!scope())return;
   const name=title.control.value.trim(),description=desc.control.value.trim()||null,kind=type.control.value,r=editing;
   if(!name){message("Informe o título.",true);return;}
   let localFile=null,external=null;
   try{
     if(!r&&kind==="link")external=https(url.control.value);
     else if(!r){localFile=file.control.files?.[0];if(!localFile||localFile.size<=0||localFile.size>MAX||!mime[kind]?.includes(localFile.type))throw Error("Arquivo inválido. Confira o formato e o limite de 50 MiB.");}
   }catch(err){message(err.message,true);return;}
   setBusy(true);message("Salvando material…");let uploadedPath=null,uploadAttempted=false;
   try{
     await ctx.mutate(async()=>{
       if(r){
         await ctx.saveRow("lesson_materials",{title:name,description},r.id,{lesson_id:lesson.id});return;
       }
       const payload={lesson_id:lesson.id,title:name,description,material_type:kind,is_published:false};
       if(external){payload.file_url=external;payload.storage_path=null;}
       else{
         if(!window.crypto?.randomUUID)throw Error("Use HTTPS ou localhost para enviar arquivos.");
         uploadedPath=lesson.id+"/"+window.crypto.randomUUID()+"."+ext[localFile.type];
         uploadAttempted=true;
         await read(A.db().storage.from(bucket).upload(uploadedPath,localFile,{contentType:localFile.type,upsert:false}));
         payload.storage_path=uploadedPath;payload.file_url=uploadedPath;
       }
       // Upload e INSERT são operações distintas. Não apagar automaticamente um objeto
       // quando a confirmação do INSERT se perdeu: o registro pode ter sido salvo.
       await ctx.saveRow("lesson_materials",payload,null);
     });
     if(scope()){setBusy(false);reset();await draw();message("Material salvo como "+(r?"informação atualizada.":"rascunho."));}
   }catch(err){if(scope()){
     const hint=uploadAttempted?" Confira a lista antes de repetir. Se o registro não existir, revise o objeto privado no Storage: "+uploadedPath:"";
     message((err?.message==="Use HTTPS ou localhost para enviar arquivos."?err.message:"Não foi possível confirmar o salvamento.")+hint,true);
   }}finally{setBusy(false);}
 });
 await draw();
}
window.WyomingGlobalMaterials=Object.freeze({student,admin});
})();
