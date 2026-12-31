/* Wyoming School Global — Etapa 18.
 * Somente RPCs do Supabase V2. Não lê gabaritos, não calcula notas ou XP no cliente.
 * Os índices das alternativas e da ordenação são enviados ao servidor sem alterações.
 */
(() => {
  "use strict";
  const A=window.WyomingAccount;
  const el=(tag,cls,txt)=>A.node(tag,cls,txt);
  const button=(txt,fn,cls="primary")=>{const b=el("button",cls,txt);b.type="button";b.addEventListener("click",fn);return b;};
  const validId=A.validId;
  const text=v=>typeof v==="string"?v:"";
  const list=v=>Array.isArray(v)?v:[];
  const finite=v=>v!==null&&v!==undefined&&v!==""&&Number.isFinite(Number(v));
  const fmt=v=>finite(v)?Number(v).toLocaleString("pt-BR"):"—";
  const object=v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{};
  const array=v=>{if(!Array.isArray(v))throw new Error("invalid_learning_response");return v;};
  const attemptId=v=>{if(!validId(v))throw new Error("invalid_attempt_response");return v;};
  const ordered=rows=>rows.slice().sort((a,b)=>Number(a.position)-Number(b.position));
  const options=q=>{const a=array(q.options);if(a.length<2||a.some(o=>typeof o!=="string"||!o.trim()))throw new Error("invalid_question_options");return a;};
  let audio=null,speech=null;
  function stop(){
    if(audio){audio.pause();audio.removeAttribute("src");audio=null;}
    if(speech){window.speechSynthesis?.cancel();speech=null;}
  }
  // A locale é a do idioma autorizado, e nunca uma constante em inglês.
  function locale(language){
    const code=String(language?.code||"").toLowerCase(),configured=String(language?.locale||"").replace(/_/g,"-");
    const defaults={es:"es-ES",en:"en-US",it:"it-IT",fr:"fr-FR",de:"de-DE"};
    if(/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(configured)&&(!code||configured.split("-")[0].toLowerCase()===code))return configured;
    return defaults[code]||code||"pt-BR";
  }
  function speak(value,language,rate,status,ctx){
    if(!ctx.active())return;
    if(!text(value)||!window.speechSynthesis||!window.SpeechSynthesisUtterance){status.textContent="Áudio indisponível neste navegador.";return;}
    stop();const u=new window.SpeechSynthesisUtterance(value);speech=u;
    u.lang=locale(language);u.rate=rate;
    u.onstart=()=>{if(ctx.active()&&speech===u)status.textContent="Reproduzindo…";};
    u.onend=()=>{if(ctx.active()&&speech===u){status.textContent="Reprodução concluída.";speech=null;}};
    u.onerror=()=>{if(ctx.active()&&speech===u){status.textContent="Não foi possível reproduzir o áudio.";speech=null;}};
    window.speechSynthesis.speak(u);
  }
  function audioActions(value,ctx){
    const controls=el("div","learning-audio"),status=el("p","muted");
    status.setAttribute("role","status");
    if(!text(value)){controls.append(el("p","muted","Áudio não configurado."));return controls;}
    controls.append(button("▶ Ouvir",()=>speak(value,ctx.language,1,status,ctx),"outline"),
      button("Ouvir devagar",()=>speak(value,ctx.language,.75,status,ctx),"outline"),
      button("Parar",()=>{stop();status.textContent="Áudio interrompido.";},"outline"),status);
    return controls;
  }
  function screen(root,ctx,kicker,title,desc){
    if(!ctx.active())return null;
    stop();root.replaceChildren();root.setAttribute("aria-busy","false");
    const card=el("article","learning-reader"),head=el("header","learning-head"),body=el("div","learning-body");
    head.append(el("p","eyebrow",kicker),el("h2","",title));
    if(desc)head.append(el("p","",desc));
    card.append(head,body);root.append(card);return body;
  }
  function row(...items){const div=el("div","learning-actions");div.append(...items);return div;}
  function paragraph(parent,value,cls=""){if(text(value).trim())parent.append(el("p",cls,value));}
  function progress(parent,done,total,label){
    if(!finite(done)||!finite(total)||Number(total)<=0)return;
    const p=el("progress","learning-progress");p.max=Number(total);p.value=Math.max(0,Math.min(Number(done),Number(total)));p.setAttribute("aria-label",label);
    parent.append(p,el("p","learning-counter",label+" · "+fmt(done)+" de "+fmt(total)));
  }
  function loading(root,ctx,label){if(ctx.active()){stop();root.setAttribute("aria-busy","true");root.replaceChildren(el("p","loading",label));}}
  function failed(root,ctx,retry,description="Não foi possível continuar. Confira a conexão e seu acesso. As respostas confirmadas permanecem salvas."){
    if(!ctx.active())return;
    const body=screen(root,ctx,"WYOMING SCHOOL GLOBAL","Não foi possível continuar",description);
    body.append(row(button("Tentar novamente",retry),button("Voltar",ctx.back,"outline")));
  }
  function feedback(body,message,error=false){
    const panel=el("div","learning-feedback"+(error?" failure":""));panel.setAttribute("role","status");
    panel.append(el("p","",message));body.append(panel);return panel;
  }
  function example(target,main,translation,extra){
    const box=el("article","learning-example");
    if(text(main))box.append(el("strong","",main));paragraph(box,translation,"muted");paragraph(box,extra);
    if(box.children.length)target.append(box);
  }
  function targetText(item,language){
    const key={en:"english",es:"spanish",it:"italian",fr:"french",de:"german"}[language.code];
    // Compatibilidade com o formato legado do CMS (english/portuguese),
    // inclusive quando esse campo contém francês, espanhol etc.
    return [item.target_text,item.target,item.term,item.phrase,item.word,item.sentence,key?item[key]:null,item.english,item.text].find(v=>text(v).trim())||"";
  }
  function translation(item){return [item.portuguese,item.translation,item.pt,item.meaning].find(v=>text(v).trim())||"";}
  function lessonContent(body,section,ctx){
    const c=object(section.content);
    switch(section.section_type){
      case "vocabulary":
      case "model_sentences":{
        const items=list(c.items).map(object);
        if(!items.length)throw new Error("empty_section");
        const table=el("div","learning-vocabulary"),header=el("div","learning-vocab-row labels");
        header.append(el("strong","",ctx.language.name||"Idioma estudado"),el("strong","","Português"));table.append(header);
        if(section.section_type==="vocabulary"){
          for(const item of items){const main=targetText(item,ctx.language);if(!main)throw new Error("invalid_vocabulary");const line=el("div","learning-vocab-row");line.append(el("span","",main),el("span","muted",translation(item)));table.append(line);}body.append(table);
        }else for(const item of items){const main=targetText(item,ctx.language);if(!main)throw new Error("invalid_sentence");example(body,main,translation(item));}
        break;
      }
      case "listening":{
        paragraph(body,c.instruction);const box=el("div","learning-example");
        box.append(audioActions(c.audio_text,ctx));body.append(box);
        if(list(c.transcript).length){const details=el("details","learning-transcript");details.append(el("summary","","Ver transcrição"));for(const raw of c.transcript){const line=object(raw);paragraph(details,[text(line.speaker),text(line.text)].filter(Boolean).join(": "));}body.append(details);}
        break;
      }
      case "grammar":
        if(text(c.topic))body.append(el("h4","",c.topic));
        paragraph(body,c.explanation);
        for(const raw of list(c.examples)){const item=object(raw);example(body,item.structure,item.sentence,item.translation);}
        break;
      case "speaking":
        paragraph(body,c.instruction);
        if(text(c.practice_text)){example(body,c.practice_text);body.append(audioActions(c.practice_text,ctx));}
        if(finite(c.repetitions)&&Number(c.repetitions)>0)paragraph(body,"Repita "+fmt(c.repetitions)+" vezes.","muted");
        break;
      default:throw new Error("unsupported_section");
    }
  }
  async function lesson(root,lesson,ctx){
    if(!ctx.active()||lesson.can_access!==true||lesson.language_id!==ctx.language.language_id||!validId(lesson.lesson_id))return;
    loading(root,ctx,"Carregando conteúdo da aula…");
    try{
      const allowed=await ctx.rpc("can_access_lesson",{p_lesson_id:lesson.lesson_id});
      if(!ctx.active())return;if(allowed!==true)throw new Error("lesson_denied");
      const sections=ordered(array(await ctx.rpc("get_lesson_content",{p_lesson_id:lesson.lesson_id})));
      if(!ctx.active())return;
      if(!sections.length||sections.some(s=>s.lesson_id!==lesson.lesson_id||!validId(s.section_id)))throw new Error("empty_or_invalid_lesson");
      let index=0,spoken=lesson.speaking_completed===true;
      const previouslySpoken=spoken;
      const checked=new Set();
      async function show(){
        if(!ctx.active())return;
        const section=sections[index],c=object(section.content);
        const body=screen(root,ctx,(ctx.language.name||"Curso").toUpperCase()+" · AULA "+String(lesson.lesson_number).padStart(2,"0"),lesson.title||"Aula",lesson.subtitle||"");
        progress(body,index+1,sections.length,"Seção");
        body.append(el("h3","",section.title||"Conteúdo"));
        try{lessonContent(body,section,ctx);}catch{feedback(body,"Esta seção ainda não está pronta. Contate a escola.",true);body.append(button("Voltar à trilha",ctx.back,"outline"));return;}
        let confirmation=null;
        // A RPC confirma a prática declarada pelo aluno; não é avaliação automática da pronúncia.
        if(section.section_type==="speaking"&&c.requires_confirmation!==false){
          const label=el("label","learning-check");confirmation=el("input");confirmation.type="checkbox";
          confirmation.checked=previouslySpoken||checked.has(section.section_id);
          label.append(confirmation,el("span","",text(c.confirmation_label)||"Realizei a prática de pronúncia desta seção."));body.append(label);
        }
        const last=index===sections.length-1;
        const prev=button("Anterior",()=>{if(index>0){index--;show();}},"outline");prev.disabled=index===0;
        const next=button(last?"Iniciar quiz":"Continuar",async()=>{
          if(next.disabled||!ctx.active())return;
          next.disabled=true;prev.disabled=true;if(confirmation)confirmation.disabled=true;
          try{
            if(section.section_type==="speaking"){
              if(confirmation&&!confirmation.checked)throw new Error("speaking_required");
              // Mesmo se o CMS dispensou checkbox, avançar voluntariamente confirma a prática.
              if(!spoken){await ctx.write("complete_speaking",{p_lesson_id:lesson.lesson_id});spoken=true;}
              if(confirmation)checked.add(section.section_id);
            }
            if(!ctx.active())return;
            if(last)await startQuiz(root,lesson,ctx,()=>{index=0;show();});
            else{index++;show();}
          }catch{if(ctx.active()){feedback(body,"Não foi possível registrar o avanço. Tente novamente.",true);next.disabled=!!confirmation&&!confirmation.checked;prev.disabled=index===0;if(confirmation)confirmation.disabled=false;}}
        });
        if(confirmation){next.disabled=!confirmation.checked;confirmation.addEventListener("change",()=>{next.disabled=!confirmation.checked;});}
        const actions=row(prev,next);
        if(!last&&previouslySpoken&&lesson.progress_status==="in_progress")actions.append(button("Ir para o quiz",()=>startQuiz(root,lesson,ctx,()=>{index=0;show();}),"outline"));
        body.append(actions,window.WyomingGlobalMaterials.student(lesson,ctx),button("Voltar à trilha",ctx.back,"outline"));
      }
      show();
    }catch{failed(root,ctx,()=>lessonReader(root,lesson,ctx),"A aula não está disponível para sua conta ou ainda não possui conteúdo publicado.");}
  }
  const lessonReader=lesson;
  function resultScreen(root,ctx,kicker,title,result,extra=[],actions=[]){
    if(!result||typeof result!=="object"||Array.isArray(result))throw new Error("invalid_result_response");
    const r=result,body=screen(root,ctx,kicker,title,"Resultado registrado pelo servidor.");
    if(!body)return;
    if(finite(r.score))body.append(el("div","learning-score",fmt(r.score)+"%"));
    body.append(el("h3","",r.passed===true?"Parabéns! Você foi aprovado.":r.passed===false?"Continue praticando.":"Tentativa finalizada."));
    if(finite(r.correct_answers)&&finite(r.total_questions))paragraph(body,fmt(r.correct_answers)+" de "+fmt(r.total_questions)+" acertos");
    if(finite(r.passing_score))paragraph(body,"Nota mínima: "+fmt(r.passing_score)+"%","muted");
    for(const node of extra)body.append(node);
    body.append(row(...actions));return body;
  }
  function choiceButtons(q,body,ctx,onSelect){
    const values=options(q),wrap=el("div","learning-options"),buttons=values.map((value,i)=>button(String.fromCharCode(65+i)+". "+value,()=>onSelect(i,buttons),"outline"));
    wrap.append(...buttons);body.append(wrap);return buttons;
  }
  function answerFeedback(body,result,buttons){
    const r=object(result);
    if(r.is_correct===true||r.is_correct===false){
      if(Number.isInteger(r.correct_option)&&buttons[r.correct_option])buttons[r.correct_option].classList.add("correct");
      if(r.is_correct===false&&Number.isInteger(r.selected_option)&&buttons[r.selected_option])buttons[r.selected_option].classList.add("incorrect");
    }
    const f=feedback(body,r.is_correct===true?"Resposta correta!":r.is_correct===false?"Resposta incorreta.":"Resposta registrada.",r.is_correct===false);
    paragraph(f,r.explanation);return f;
  }
  async function startQuiz(root,lesson,ctx,back){
    loading(root,ctx,"Preparando o quiz…");
    try{
      const id=attemptId(await ctx.write("start_quiz",{p_lesson_id:lesson.lesson_id}));
      if(ctx.active())await quizPlayer(root,lesson,ctx,id,back);
    }catch{failed(root,ctx,()=>startQuiz(root,lesson,ctx,back));}
  }
  async function quizPlayer(root,lesson,ctx,id,back){
    if(!ctx.active())return;
    loading(root,ctx,"Buscando perguntas e respostas registradas…");
    try{
      const qs=ordered(array(await ctx.rpc("get_quiz_questions",{p_attempt_id:id})));
      if(!ctx.active())return;
      if(!qs.length||qs.some(q=>!validId(q.question_id)||typeof q.is_answered!=="boolean"))throw new Error("invalid_quiz");
      const done=qs.filter(q=>q.is_answered===true).length;
      const q=qs.find(x=>x.is_answered!==true);
      const body=screen(root,ctx,"QUIZ · "+ctx.language.name.toUpperCase(),lesson.title||"Quiz",q?"Escolha uma alternativa.":"Todas as respostas foram confirmadas.");
      progress(body,done,qs.length,"Respostas registradas");
      if(!q){
        let inFlight=false;
        const finish=button("Ver resultado",async()=>{
          if(inFlight||!ctx.active())return;inFlight=true;finish.disabled=true;
          try{
            const r=await ctx.write("finish_quiz",{p_attempt_id:id},true);
            if(!ctx.active())return;
            const extra=[];
            if(finite(r?.xp_earned))extra.push(el("p","learning-xp","XP desta tentativa: "+fmt(r.xp_earned)));
            resultScreen(root,ctx,"RESULTADO DO QUIZ",lesson.title||"Quiz",r,extra,[button("Voltar à trilha",ctx.back),button("Revisar conteúdo",back,"outline"),button("Refazer quiz",()=>startQuiz(root,lesson,ctx,back),"outline")]);
          }catch{failed(root,ctx,()=>quizPlayer(root,lesson,ctx,id,back));}
        });
        body.append(row(finish,button("Voltar à trilha",ctx.back,"outline")));return;
      }
      body.append(el("h3","",q.question));
      let inFlight=false;
      choiceButtons(q,body,ctx,async(i,buttons)=>{
        if(inFlight||!ctx.active())return;inFlight=true;buttons.forEach(b=>b.disabled=true);
        try{
          const r=await ctx.write("submit_quiz_answer",{p_attempt_id:id,p_question_id:q.question_id,p_selected_option:i});
          if(!ctx.active())return;
          const f=answerFeedback(body,r,buttons);
          f.append(button("Continuar",()=>quizPlayer(root,lesson,ctx,id,back)));
        }catch{if(ctx.active()){feedback(body,"Não foi possível confirmar a resposta. Consulte a tentativa antes de reenviar.",true).append(button("Consultar tentativa",()=>quizPlayer(root,lesson,ctx,id,back),"outline"));}}
      });
      body.append(button("Sair e retomar depois",ctx.back,"outline"));
    }catch{failed(root,ctx,()=>quizPlayer(root,lesson,ctx,id,back));}
  }
  // Revisão — o servidor entrega apenas a fila permitida ao aluno.
  async function review(root,ctx){
    if(!ctx.active()||ctx.busy())return;
    loading(root,ctx,"Consultando revisões…");
    try{
      const [queue,stats]=await Promise.all([ctx.rpc("get_my_review_queue",{p_language_id:ctx.language.language_id}),ctx.rpc("get_my_review_stats",{p_language_id:ctx.language.language_id})]);
      if(!ctx.active())return;
      const rows=array(queue).filter(q=>q.language_id===ctx.language.language_id&&validId(q.review_id));
      const s=object(stats);
      const body=screen(root,ctx,"REVISÃO DIÁRIA · "+ctx.language.name.toUpperCase(),"Pratique o que aprendeu","Reforce suas dificuldades neste idioma.");
      const metrics=el("div","learning-metrics");
      for(const [label,value,unit] of [["Disponíveis hoje",s.due_reviews,""],["Agendadas",s.scheduled_reviews,""],["Concluídas",s.completed_reviews,""],["Aproveitamento",s.accuracy,"%"]]){
        if(finite(value)){const e=el("div","learning-metric");e.append(el("small","",label),el("strong","",fmt(value)+unit));metrics.append(e);}
      }
      if(metrics.children.length)body.append(metrics);
      if(!rows.length){body.append(el("div","empty","Nenhuma revisão disponibilizada no momento. Continue estudando e volte mais tarde."));return;}
      body.append(el("h3","",rows.length+" "+(rows.length===1?"revisão":"revisões")+" na sua fila"),button("Começar revisão",()=>reviewPlayer(root,ctx,rows,0)));
    }catch{failed(root,ctx,()=>review(root,ctx));}
  }
  function reviewPlayer(root,ctx,rows,index){
    if(!ctx.active())return;
    try{
      const q=rows[index];
      const body=screen(root,ctx,"REVISÃO · "+ctx.language.name.toUpperCase(),q?"Revisão "+(index+1)+" de "+rows.length:"Sessão concluída",q?"Aula "+q.lesson_number+" — "+(q.lesson_title||""):"Suas respostas foram registradas pelo servidor.");
      progress(body,index,rows.length,"Revisões respondidas");
      if(!q){body.append(button("Voltar à central",()=>review(root,ctx)));return;}
      body.append(el("h3","",q.question));
      let inFlight=false;
      choiceButtons(q,body,ctx,async(i,buttons)=>{
        if(inFlight||!ctx.active())return;inFlight=true;buttons.forEach(b=>b.disabled=true);
        try{
          const r=await ctx.write("submit_review_answer",{p_review_id:q.review_id,p_selected_option:i},true);
          if(!ctx.active())return;const f=answerFeedback(body,r,buttons);
          if(r?.completed===true)paragraph(f,"Revisão concluída.");
          else if(r?.completed===false)paragraph(f,"Revisão registrada na fila.");
          f.append(button("Continuar",()=>reviewPlayer(root,ctx,rows,index+1)));
        }catch{if(ctx.active())feedback(body,"Não foi possível confirmar a resposta. Atualize a fila de revisão.",true).append(button("Atualizar fila",()=>review(root,ctx),"outline"));}
      });
      body.append(button("Voltar à central",()=>review(root,ctx),"outline"));
    }catch{failed(root,ctx,()=>review(root,ctx));}
  }
  async function assessments(root,ctx){
    if(!ctx.active()||ctx.busy())return;
    loading(root,ctx,"Consultando avaliações…");
    try{
      const records=array(await ctx.rpc("get_my_phase_assessments",{p_language_id:ctx.language.language_id}));
      if(!ctx.active())return;
      const rows=records.filter(a=>a.language_id===ctx.language.language_id&&a.is_published===true&&validId(a.assessment_id));
      const body=screen(root,ctx,"AVALIAÇÕES · "+ctx.language.name.toUpperCase(),"Comprove seu progresso","Acompanhe as avaliações publicadas e os requisitos de cada fase.");
      if(!rows.length){body.append(el("div","empty","Nenhuma avaliação publicada neste idioma."));return;}
      const grid=el("div","learning-assessment-grid");
      for(const a of rows){
        const card=el("article","learning-assessment"),resume=validId(a.active_attempt_id);
        const status=resume?"Em andamento":a.has_passed===true?"Aprovada":a.can_start===true?"Disponível":"Aguardando requisitos";
        card.append(el("span","status-chip"+(resume||a.has_passed===true||a.can_start===true?" available":""),status),el("h3","",a.title||"Avaliação"));
        paragraph(card,a.description);
        if(finite(a.required_questions)&&finite(a.passing_score))paragraph(card,fmt(a.required_questions)+" questões · Nota mínima "+fmt(a.passing_score)+"%");
        progress(card,a.completed_lessons,a.required_lessons,"Aulas exigidas concluídas");
        if(finite(a.best_score))paragraph(card,"Melhor nota: "+fmt(a.best_score)+"%");
        if(finite(a.completed_attempts))paragraph(card,"Tentativas concluídas: "+fmt(a.completed_attempts),"muted");
        if(resume||a.can_start===true)card.append(button(resume?"Retomar avaliação":"Ver instruções",()=>assessmentIntro(root,ctx,a)));
        grid.append(card);
      }
      body.append(grid);
    }catch{failed(root,ctx,()=>assessments(root,ctx));}
  }
  function assessmentIntro(root,ctx,a){
    if(ctx.busy()||!ctx.active()||a.language_id!==ctx.language.language_id||a.is_published!==true||(!validId(a.active_attempt_id)&&a.can_start!==true))return;
    const body=screen(root,ctx,"AVALIAÇÃO · "+ctx.language.name.toUpperCase(),a.title||"Avaliação",a.description||"Leia as instruções com atenção.");
    body.append(el("h3","","Antes de começar"),el("p","","Cada resposta confirmada é definitiva. O resultado será apresentado ao finalizar a tentativa. Você pode sair e retomar depois."));
    if(finite(a.required_questions)&&finite(a.passing_score))paragraph(body,fmt(a.required_questions)+" questões · Nota mínima "+fmt(a.passing_score)+"%");
    const start=button(validId(a.active_attempt_id)?"Retomar":"Iniciar avaliação",async()=>{
      if(start.disabled||!ctx.active())return;start.disabled=true;loading(root,ctx,"Preparando avaliação…");
      try{
        // A V2 recebe assessment_id (UUID), não o antigo código global.
        const id=validId(a.active_attempt_id)?a.active_attempt_id:attemptId(await ctx.write("start_phase_assessment",{p_assessment_id:a.assessment_id}));
        if(ctx.active())await assessmentPlayer(root,ctx,a,id);
      }catch{failed(root,ctx,()=>assessments(root,ctx));}
    });
    body.append(row(start,button("Voltar",()=>assessments(root,ctx),"outline")));
  }
  function listeningAssessment(body,q,ctx){
    let url=null;
    if(text(q.audio_url)){try{const parsed=new URL(q.audio_url);if(parsed.protocol==="https:")url=parsed.href;}catch{}}
    if(url){
      // Audio montado somente para esta tela. Nunca revela a transcrição do teste.
      const player=el("audio","learning-player");player.controls=true;player.preload="none";player.src=url;body.append(player);audio=player;
    }else body.append(audioActions(q.audio_text,ctx));
  }
  async function assessmentPlayer(root,ctx,a,id){
    loading(root,ctx,"Carregando questões da avaliação…");
    try{
      const questions=ordered(array(await ctx.rpc("get_phase_assessment_questions",{p_attempt_id:id})));
      if(!ctx.active())return;
      if(!questions.length||questions.some(q=>q.assessment_id!==a.assessment_id||!validId(q.question_id)||typeof q.is_answered!=="boolean"))throw new Error("invalid_assessment");
      const done=questions.filter(q=>q.is_answered===true).length,q=questions.find(q=>!q.is_answered),back=()=>assessments(root,ctx);
      const body=screen(root,ctx,"AVALIAÇÃO · "+ctx.language.name.toUpperCase(),a.title||"Avaliação",q?"Confirme sua resposta antes de avançar.":"Todas as respostas foram registradas.");
      progress(body,done,questions.length,"Respostas confirmadas");
      let inFlight=false;
      if(!q){
        const finish=button("Finalizar avaliação",async()=>{
          if(inFlight||!ctx.active())return;inFlight=true;finish.disabled=true;
          try{const r=await ctx.write("finish_phase_assessment",{p_attempt_id:id},true);if(!ctx.active())return;
            const extra=[];
            if(list(r?.review_modules).length){const m=el("div","learning-example");m.append(el("h4","","Módulos recomendados para revisão"));for(const item of r.review_modules)paragraph(m,[item.module_code,item.module_title].filter(Boolean).join(" — ")+(finite(item.incorrect_answers)?" · "+fmt(item.incorrect_answers)+" erro(s)":""));extra.push(m);}
            resultScreen(root,ctx,"RESULTADO DA AVALIAÇÃO",a.title||"Avaliação",r,extra,[button("Voltar à central",back),button("Minha jornada",ctx.back,"outline")]);
          }catch{failed(root,ctx,()=>assessmentPlayer(root,ctx,a,id));}
        });
        body.append(row(finish,button("Sair e retomar depois",back,"outline")));return;
      }
      body.append(el("h3","",q.question));
      if(q.question_type==="listening")listeningAssessment(body,q,ctx);
      const values=options(q),choices=el("div","learning-options");let selected=null,sequence=[];
      const confirm=button("Confirmar resposta",async()=>{
        if(inFlight||confirm.disabled||!ctx.active())return;inFlight=true;confirm.disabled=true;stop();
        try{await ctx.write("submit_phase_assessment_answer",{p_attempt_id:id,p_question_id:q.question_id,p_answer:q.question_type==="word_order"?sequence.slice():selected});if(ctx.active())await assessmentPlayer(root,ctx,a,id);}
        catch{failed(root,ctx,()=>assessmentPlayer(root,ctx,a,id));}
      });
      confirm.disabled=true;
      if(q.question_type==="word_order"){
        const display=el("p","learning-sequence");display.setAttribute("aria-live","polite");
        function draw(){
          choices.replaceChildren();display.textContent=sequence.length?sequence.map(i=>values[i]).join(" "):"Selecione as palavras na ordem correta.";
          values.forEach((v,i)=>{const b=button(v,()=>{if(!inFlight){sequence.push(i);draw();}},"outline");b.disabled=sequence.includes(i);choices.append(b);});
          const undo=button("Desfazer última palavra",()=>{if(!inFlight){sequence.pop();draw();}},"outline");undo.disabled=!sequence.length;choices.append(undo);
          confirm.disabled=sequence.length!==values.length;
        }
        body.append(display);draw();
      }else{
        const buttons=values.map((v,i)=>button(String.fromCharCode(65+i)+". "+v,()=>{if(inFlight)return;selected=i;buttons.forEach((b,j)=>b.setAttribute("aria-pressed",String(i===j)));confirm.disabled=false;},"outline"));
        buttons.forEach(b=>b.setAttribute("aria-pressed","false"));choices.append(...buttons);
      }
      body.append(choices,confirm,el("p","muted","Após confirmar, sua resposta não poderá ser alterada."),button("Sair e retomar depois",back,"outline"));
    }catch{failed(root,ctx,()=>assessmentPlayer(root,ctx,a,id));}
  }
  window.WyomingLearning=Object.freeze({lesson:lessonReader,review,assessments,stop});
})();
