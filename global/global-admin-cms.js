/* CMS Global — Etapa 19. Somente metadados permitidos em escrita direta.
 * Seções, quiz e publicação são transacionais por RPC. */
(() => {
"use strict";
const A=window.WyomingAccount;
const tables=["course_levels","course_modules","course_lessons"];
const names=["Níveis","Módulos","Aulas"],singular=["nível","módulo","aula"];
const columns=[
"id,language_id,code,title,subtitle,description,position,planned_lessons,is_published",
"id,language_id,level_id,code,title,description,position,is_published",
"id,language_id,module_id,lesson_number,title,subtitle,objective,grammar_topic,duration_min,duration_max,position,passing_score,xp_reward,is_published"
];
const meta=[
[["code","Código","text"],["title","Título","text"],["subtitle","Subtítulo","text",true],["description","Descrição","textarea",true],["position","Posição","number"],["planned_lessons","Aulas planejadas","number",true]],
[["level_id","Nível","parent"],["code","Código","text"],["title","Título","text"],["description","Descrição","textarea",true],["position","Posição","number"]],
[["module_id","Módulo","parent"],["lesson_number","Número da aula no idioma","number"],["title","Título","text"],["subtitle","Subtítulo","text",true],["objective","Objetivo","textarea",true],["grammar_topic","Tópico gramatical","text",true],["duration_min","Duração mínima (min)","number"],["duration_max","Duração máxima (min)","number"],["position","Posição no módulo","number"],["passing_score","Nota mínima (%)","number"],["xp_reward","XP","number"]]
];
const sectionTypes={vocabulary:"Vocabulário",model_sentences:"Frases modelo",listening:"Compreensão auditiva",grammar:"Gramática",speaking:"Prática oral"};
const structural=new Set(["code","position","level_id","module_id","lesson_number","passing_score","xp_reward"]);
function render(root,ctx){
 const {el,btn,heading,panel,actions,empty,info,badge,input,selectField,select}=ctx;
 let selected=ctx.languages.find(l=>l.id===ctx.selected)||ctx.languages[0]||null,kind=2,data=[[],[],[]],generation=0;
 const live=g=>ctx.active()&&g===generation;
 function report(e){ctx.notice("Não foi possível concluir. "+(typeof e?.message==="string"?e.message.slice(0,240):"Confira a conexão e as regras do banco."),true);}
 function reset(){ctx.notice();root.replaceChildren();}
 function courseHeader(description){
   const picker=select([["","Selecione um idioma"],...ctx.languages.map(l=>[l.id,(l.flag_emoji||"")+" "+l.name])],"Idioma do CMS");
   picker.value=selected?.id||"";
   picker.addEventListener("change",()=>{if(ctx.busy())return;selected=ctx.languages.find(l=>l.id===picker.value)||null;load();});
   root.append(heading("Cursos e conteúdo",description),el("div","admin-filters"));root.lastChild.append(picker);
 }
 async function load(){
   if(!ctx.active()||ctx.busy())return;
   const g=++generation;reset();courseHeader("Escolha o idioma e gerencie sua própria estrutura acadêmica.");
   if(!selected){root.append(empty("Selecione ou cadastre um idioma primeiro."));return;}
   const id=selected.id;root.append(el("p","loading","Carregando estrutura de "+selected.name+"…"));
   try{
     const result=await Promise.all(tables.map((t,i)=>ctx.rows(t,columns[i],{language_id:id},[i===2?"lesson_number":"position","id"])));
     if(!live(g))return;data=result.map(a=>a.filter(r=>r.language_id===id&&A.validId(r.id)));listPage();
   }catch(e){if(live(g)){root.replaceChildren(heading("Cursos e conteúdo",selected.name),panel("Falha ao carregar",btn("Tentar novamente",load,"primary")));report(e);}}
 }
 function listPage(){
   if(!ctx.active()||ctx.busy())return;
   ++generation;reset();courseHeader("Estrutura de "+selected.name+". A publicação exige conteúdo salvo e validação no servidor.");
   const metrics=el("div","admin-stats");for(let i=0;i<3;i++){const card=el("article","admin-stat");card.append(el("small","",names[i]),el("strong","",String(data[i].length)),el("p","","Publicados: "+data[i].filter(r=>r.is_published).length));metrics.append(card);}root.append(metrics);
   const nav=actions(...names.map((n,i)=>btn(n,()=>{kind=i;listPage();},kind===i?"primary":"outline")));root.append(nav,heading(names[kind],null,btn("Novo "+singular[kind],()=>edit(null),"primary")));
   const search=el("input");search.type="search";search.placeholder="Buscar por título ou número";search.setAttribute("aria-label",search.placeholder);const bar=el("div","admin-filters");bar.append(search);const list=el("div","admin-list");root.append(bar,list);
   function draw(){list.replaceChildren();const q=search.value.toLowerCase();const items=data[kind].filter(r=>[r.title,r.code,r.lesson_number].join(" ").toLowerCase().includes(q));
     if(!items.length){list.append(empty("Nenhum "+singular[kind]+" cadastrado neste idioma."));return;}
     for(const r of items){const card=el("article","admin-record"),top=el("div","admin-record-head");top.append(el("h3","",(r.code??r.lesson_number)+" — "+r.title),badge(r.is_published?"published":"inactive",r.is_published?"Publicado":"Rascunho"));card.append(top);
       if(kind>0){const parent=data[kind-1].find(p=>p.id===(kind===1?r.level_id:r.module_id));if(parent)card.append(el("p","muted",names[kind-1]+": "+parent.title));}
       const b=actions(btn("Editar metadados",()=>edit(r)));
       if(kind===2)b.append(btn(r.is_published?"Ver conteúdo":"Editar conteúdo",()=>pedagogy(r),"primary"),btn("Pré-visualizar",()=>preview(r)),btn("Materiais",()=>materials(r)));
       card.append(b);list.append(card);}
   }
   search.addEventListener("input",draw);draw();
 }
 function edit(record){
   if(!ctx.active()||ctx.busy())return;const k=kind,g=++generation,id=selected.id;reset();root.append(heading(record?"Editar "+singular[k]:"Novo "+singular[k],selected.name,btn("Voltar",listPage)));
   if(k>0&&!data[k-1].length){root.append(panel("Estrutura incompleta",info("Cadastre primeiro "+singular[k-1]+" neste idioma."),btn("Ir para "+names[k-1],()=>{kind=k-1;listPage();},"primary")));return;}
   const form=el("form","admin-panel admin-form"),fields=el("div","admin-fields"),controls={};
   const defaults={position:data[k].reduce((max,r)=>Math.max(max,Number(r.position)||0),0)+1,lesson_number:data[2].reduce((max,r)=>Math.max(max,Number(r.lesson_number)||0),0)+1,duration_min:15,duration_max:20,passing_score:70,xp_reward:50};
   for(const [key,label,type,optional] of meta[k]){
     const f=type==="parent"?selectField(label,[["","Selecione"],...data[k-1].map(p=>[p.id,(p.code||p.lesson_number)+" — "+p.title])],record?.[key]||""):input(label,record?.[key]??defaults[key]??"",type,type==="textarea");
     f.control.required=!optional;if(type==="number"){f.control.step=1;f.control.min=key==="xp_reward"?0:1;if(key==="passing_score")f.control.max=100;}
     if(record?.is_published&&structural.has(key))f.control.disabled=true;controls[key]=f.control;fields.append(f.label);
   }
   const save=el("button","primary","Salvar registro");save.type="submit";
   form.append(fields,info(record?.is_published?"Os campos estruturais estão protegidos. Somente metadados permitidos podem ser corrigidos.":"O registro é criado como rascunho por padrão. A publicação acontece pela aula, após validação do conteúdo."),actions(save,btn("Cancelar",listPage)));root.append(form);
   form.addEventListener("submit",async e=>{
     e.preventDefault();if(!live(g)||ctx.busy()||save.disabled)return;
     const payload={};
     try{for(const [key,label,type,optional] of meta[k]){
       const c=controls[key];if(c.disabled)continue;const v=String(c.value).trim();
       if(!v&&!optional)throw Error("Preencha "+label+".");
       if(type==="number"){const n=v?Number(v):null;if(n!==null&&(!Number.isSafeInteger(n)||n<(key==="xp_reward"?0:1)||n>2147483647||(key==="passing_score"&&n>100)))throw Error("Valor inválido em "+label+".");payload[key]=n;}
       else if(type==="parent"){if(!data[k-1].some(p=>p.id===v&&p.language_id===id))throw Error("Selecione um registro do mesmo idioma.");payload[key]=v;}
       else payload[key]=v||null;
     }
     if(k===2&&Number(controls.duration_max.value)<Number(controls.duration_min.value))throw Error("A duração máxima deve ser maior ou igual à mínima.");
     if(!record)payload.language_id=id;
     save.disabled=true;
     await ctx.mutate(()=>ctx.saveRow(tables[k],payload,record?.id,{language_id:id}));
     if(live(g)){await load();if(ctx.active())ctx.notice("Registro salvo.");}
     }catch(err){if(live(g))report(err);}finally{save.disabled=false;}
   });
 }
 function materials(record){
   if(!ctx.active()||ctx.busy()||record.language_id!==selected.id)return;
   const g=++generation;
   window.WyomingGlobalMaterials.admin(root,record,selected,{...ctx,active:()=>live(g)},listPage);
 }
 async function content(record){
   const [sections,questions]=await Promise.all([ctx.rows("lesson_sections","id,lesson_id,section_type,title,content,position",{lesson_id:record.id},["position","id"]),ctx.rows("quiz_questions","id,lesson_id,question,options,position",{lesson_id:record.id},["position","id"])]);
   if(sections.some(s=>s.lesson_id!==record.id)||questions.some(q=>q.lesson_id!==record.id))throw Error("Dados fora do escopo da aula.");
   // Consulta de gabaritos apenas com IDs das perguntas desta aula; RLS exige admin.
   const keys=[];
   for(let i=0;i<questions.length;i+=100){const ids=questions.slice(i,i+100).map(q=>q.id);
     const response=await A.read(A.db().from("quiz_answer_keys").select("question_id,correct_option,explanation").in("question_id",ids));
     if(!Array.isArray(response))throw Error("Gabaritos indisponíveis.");keys.push(...response.filter(k=>ids.includes(k.question_id)));
   }
   return {sections,questions,keys};
 }
 const targetText=(i)=>{const key={es:"spanish",en:"english",it:"italian",fr:"french",de:"german"}[selected.code];return i.target??i.target_text??i[key]??i.english??i.term??i.word??i.sentence??i.text??"";};
 async function pedagogy(record){
   if(!ctx.active()||ctx.busy()||record.language_id!==selected.id)return;const g=++generation;reset();root.append(heading(record.lesson_number+" — "+record.title,selected.name,btn("Voltar",listPage)),el("p","loading","Carregando conteúdo salvo…"));
   try{
     const {sections,questions,keys}=await content(record);if(!live(g))return;
     reset();root.append(heading(record.lesson_number+" — "+record.title,selected.name,btn("Voltar",listPage)));
     const readonly=record.is_published||sections.some(s=>!Object.hasOwn(sectionTypes,s.section_type));
     const form=el("form","admin-panel admin-form");form.append(info(readonly?"Conteúdo protegido ou formato não suportado. Consulta sem alterações.":"Edite as seções e o quiz. Salve tudo em uma operação, confira a prévia e só depois publique."));
     const sectionBox=el("div","admin-list"),quizBox=el("div","admin-list"),sr=[],qr=[];
     function f(parent,label,value="",multi=false){const x=input(label,value,multi?"textarea":"text",multi);x.control.required=true;x.control.disabled=readonly;parent.append(x.label);return x.control;}
     function group(parent,title,items,defs){const box=el("div","admin-list"),readers=[];parent.append(el("h4","",title),box);
       function add(item={}){const p=el("div","admin-section"),controls=defs.map(([k,label])=>[k,f(p,label,item[k]??"")]);const read=()=>Object.fromEntries(controls.map(([k,v])=>[k,v.value.trim()]));readers.push(read);if(!readonly)p.append(btn("Remover item",()=>{if(ctx.busy())return;readers.splice(readers.indexOf(read),1);p.remove();},"outline admin-danger"));box.append(p);}
       (Array.isArray(items)?items:[]).forEach(add);if(!readonly)parent.append(btn("Adicionar item",()=>{if(!ctx.busy())add();}));return ()=>readers.map(r=>r());
     }
     function addSection(type,s={}){
       const card=el("div","admin-section"),c=s.content||{};card.append(el("h3","",sectionTypes[type]||type));
       const title=f(card,"Título",s.title||sectionTypes[type]||type);let read;
       if(type==="vocabulary"||type==="model_sentences"){
         const items=(Array.isArray(c.items)?c.items:[]).map(i=>({target:targetText(i),translation:i.translation??i.portuguese??i.pt??""}));
         // Contrato multilíngue do CMS V2: target/translation; leitura aceita conteúdo legado.
         const get=group(card,"Itens",items,[["target",selected.name],["translation","Português"]]);read=()=>({items:get()});
       }else if(type==="listening"){
         const instruction=f(card,"Instrução",c.instruction,true),audio=f(card,"Texto para reprodução",c.audio_text,true),get=group(card,"Transcrição",c.transcript,[["speaker","Pessoa"],["text","Fala"]]);
         read=()=>({instruction:instruction.value.trim(),audio_text:audio.value.trim(),audio_type:"speech_synthesis",language:selected.locale,transcript:get()});
       }else if(type==="grammar"){
         const topic=f(card,"Tópico",c.topic),explanation=f(card,"Explicação",c.explanation,true),get=group(card,"Exemplos",c.examples,[["structure","Estrutura"],["sentence","Frase"],["translation","Tradução"]]);
         read=()=>({topic:topic.value.trim(),explanation:explanation.value.trim(),examples:get()});
       }else if(type==="speaking"){
         const instruction=f(card,"Instrução",c.instruction,true),practice=f(card,"Texto para praticar",c.practice_text,true),reps=f(card,"Repetições",c.repetitions??3),label=f(card,"Confirmação",c.confirmation_label||"Realizei a prática oral.");reps.type="number";reps.min=1;reps.step=1;
         read=()=>({instruction:instruction.value.trim(),practice_text:practice.value.trim(),repetitions:Number(reps.value),requires_confirmation:true,confirmation_label:label.value.trim()});
       }else{card.append(el("pre","admin-json",JSON.stringify(c,null,2)));read=()=>c;}
       const getter=()=>({section_type:type,title:title.value.trim(),content:read()});sr.push(getter);
       if(!readonly)card.append(btn("Remover seção",()=>{if(ctx.busy())return;sr.splice(sr.indexOf(getter),1);card.remove();},"outline admin-danger"));sectionBox.append(card);
     }
     function addQuestion(q={}){
       const card=el("div","admin-section"),key=keys.find(k=>k.question_id===q.id)||{};card.append(el("h3","","Pergunta do quiz"));
       const question=f(card,"Pergunta",q.question,true),opts=Array.from({length:4},(_,i)=>f(card,"Alternativa "+(i+1),q.options?.[i]));
       const correct=selectField("Alternativa correta",[["","Selecione"],...[0,1,2,3].map(i=>[String(i),"Alternativa "+(i+1)])],key.correct_option??"");correct.control.required=true;correct.control.disabled=readonly;card.append(correct.label);
       const explanation=f(card,"Explicação",key.explanation,true);
       const getter=()=>{if(correct.control.value==="")throw Error("Indique o gabarito de cada pergunta.");return {question:question.value.trim(),options:opts.map(o=>o.value.trim()),correct_option:Number(correct.control.value),explanation:explanation.value.trim()};};qr.push(getter);
       if(!readonly)card.append(btn("Remover pergunta",()=>{if(ctx.busy())return;qr.splice(qr.indexOf(getter),1);card.remove();},"outline admin-danger"));quizBox.append(card);
     }
     form.append(el("h3","","Seções pedagógicas"),sectionBox);sections.forEach(s=>addSection(s.section_type,s));
     if(!readonly)form.append(actions(...Object.entries(sectionTypes).map(([k,v])=>btn("+ "+v,()=>{if(!ctx.busy())addSection(k);}))));
     form.append(el("h3","","Quiz"),quizBox);questions.forEach(addQuestion);
     if(!readonly){
       form.append(btn("Adicionar pergunta",()=>{if(!ctx.busy())addQuestion();}));
       const save=el("button","primary","Salvar rascunho");save.type="submit";form.append(actions(save,btn("Voltar",listPage)));
       form.addEventListener("submit",async e=>{
         e.preventDefault();if(!live(g)||ctx.busy()||save.disabled)return;
         try{const ss=sr.map(r=>r()),qq=qr.map(r=>r());if(!ss.length||!qq.length)throw Error("Inclua seções e perguntas antes de salvar.");
           if(ss.some(s=>!s.title)||qq.some(q=>!q.question||!q.explanation||q.options.some(o=>!o)||!Number.isInteger(q.correct_option)||q.correct_option<0||q.correct_option>3))throw Error("Preencha todas as seções, perguntas e gabaritos.");
           save.disabled=true;await ctx.mutate(()=>ctx.rpc("cms_save_draft_content",{p_lesson_id:record.id,p_sections:ss,p_questions:qq}));if(live(g)){await pedagogy(record);if(ctx.active())ctx.notice("Conteúdo salvo. Confira a prévia antes de publicar.");}
         }catch(err){if(live(g))report(err);}finally{save.disabled=false;}
       });
     }else form.append(btn("Voltar",listPage));
     root.append(form);
   }catch(e){if(live(g)){root.replaceChildren(heading("Erro ao consultar conteúdo",selected.name),btn("Voltar",listPage));report(e);}}
 }
 async function preview(record){
   if(!ctx.active()||ctx.busy()||record.language_id!==selected.id)return;const g=++generation;reset();root.append(heading("Prévia administrativa",selected.name,btn("Voltar",listPage)),el("p","loading","Carregando prévia salva…"));
   try{
     const {sections,questions,keys}=await content(record);if(!live(g))return;
     reset();root.append(heading(record.lesson_number+" — "+record.title,selected.name+" · "+record.duration_min+"–"+record.duration_max+" min",btn("Voltar",listPage)),info("Prévia do conteúdo salvo. Não cria tentativa, progresso nem XP."));
     for(const s of sections){const c=s.content||{},p=panel(s.title,el("p","eyebrow",sectionTypes[s.section_type]||s.section_type));
       for(const k of ["instruction","topic","explanation","audio_text","practice_text"])if(c[k])p.append(el("p","",c[k]));
       for(const i of Array.isArray(c.items)?c.items:[])p.append(el("p","",targetText(i)+" — "+(i.translation??i.portuguese??"")));
       for(const i of Array.isArray(c.transcript)?c.transcript:[])p.append(el("p","",(i.speaker||"")+": "+(i.text||"")));
       for(const i of Array.isArray(c.examples)?c.examples:[])p.append(el("p","",[i.structure,i.sentence,i.translation].filter(Boolean).join(" — ")));
       if(c.repetitions)p.append(el("p","muted","Repetições: "+c.repetitions));root.append(p);}
     root.append(heading("Quiz","Nota mínima "+record.passing_score+"% · "+record.xp_reward+" XP"));
     for(const q of questions){const k=keys.find(x=>x.question_id===q.id),p=panel(q.question);for(const [i,opt] of (Array.isArray(q.options)?q.options:[]).entries())p.append(el("p","",String.fromCharCode(65+i)+". "+opt+(k?.correct_option===i?" — correta":"")));p.append(el("p","muted",k?.explanation||"Gabarito ausente."));root.append(p);}
     if(!sections.length||!questions.length)root.append(empty("A aula ainda não tem seções ou perguntas salvas."));
     if(!record.is_published){
       const publish=btn("Validar e publicar aula",async()=>{if(!live(g)||ctx.busy()||publish.disabled)return;if(!window.confirm("Publicar esta aula de "+selected.name+" e sua hierarquia? O conteúdo publicado ficará protegido contra alteração. Confira que a prévia está correta."))return;publish.disabled=true;try{await ctx.mutate(()=>ctx.rpc("cms_publish_lesson",{p_lesson_id:record.id}));if(live(g)){await load();if(ctx.active())ctx.notice("Aula publicada. O acesso ao idioma e às matrículas permanece independente.");}}catch(err){if(live(g))report(err);}finally{publish.disabled=false;}},"primary");
       publish.disabled=!sections.length||!questions.length||questions.some(q=>!keys.some(k=>k.question_id===q.id));
       root.append(panel("Publicação",info("A RPC valida a aula salva e publica a hierarquia necessária. Isso não abre vendas nem disponibiliza um idioma em breve."),publish));
     }
   }catch(e){if(live(g)){root.replaceChildren(heading("Erro ao consultar prévia",selected.name),btn("Voltar",listPage));report(e);}}
 }
 load();
}
window.WyomingAdminCMS=Object.freeze({render});
})();
