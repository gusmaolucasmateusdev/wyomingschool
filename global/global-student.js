/* Wyoming School Global — Etapa 20.
   Cada consulta acadêmica recebe o UUID autorizado do idioma selecionado.
   Nenhuma permissão é concedida pelo navegador; RPCs e RLS validam o acesso. */
(() => {
  "use strict";
  const A=window.WyomingAccount, $=id=>document.getElementById(id);
  const make=(tag,cls,txt)=>A.node(tag,cls,txt);
  const root=$("view");
  const titles={languages:"Meus idiomas",overview:"Visão geral",journey:"Minha jornada",progress:"Meu progresso",favorites:"Favoritos",review:"Revisão diária",assessments:"Avaliações",certificates:"Certificados",certificate_archive:"Meus certificados",lesson:"Ambiente de aprendizagem"};
  const nav=[...document.querySelectorAll("[data-view]")];
  let account=null,language=null,course=null,view="languages",epoch=0,loadingAccount=false,mutation=false;
  const number=v=>Number.isFinite(Number(v))?Math.max(0,Number(v)):0;
  const fmt=v=>number(v).toLocaleString("pt-BR");
  const percent=v=>Math.min(100,number(v));
  const isOpen=l=>l?.status==="available"&&l.can_access===true&&A.validId(l.language_id);
  const btn=(txt,handler,cls="primary")=>{const b=make("button",cls,txt);b.type="button";b.addEventListener("click",handler);return b;};
  const link=(txt,page,cls="outline")=>{const a=make("a",cls,txt);a.href=A.url(page);return a;};
  const badge=(txt,cls="")=>make("span","status-chip "+cls,txt);
  const empty=(title,body)=>{const e=make("div","empty");e.append(make("strong","",title),make("p","",body));return e;};
  const showNotice=(txt="",fail=false)=>{const n=$("notice");n.textContent=txt;n.hidden=!txt;n.className="notice"+(fail?" error":"");n.setAttribute("role",fail?"alert":"status");};
  const busy=(value)=>root.setAttribute("aria-busy",String(value));
  const loading=(txt="Carregando seu curso…")=>{root.replaceChildren(make("p","loading",txt));busy(true);};
  function heading(title,desc,action){
    const h=make("div","heading"), group=make("div");
    group.append(make("h2","",title));
    if(desc)group.append(make("p","",desc));
    h.append(group);if(action)h.append(action);return h;
  }
  function hero(kicker,title,desc,action){
    const h=make("div","hero");
    h.append(make("p","eyebrow",kicker),make("h2","",title),make("p","",desc));
    if(action)h.append(action);return h;
  }
  function pane(title,desc,action){
    const e=make("article","pane");
    e.append(make("h3","",title),make("p","muted",desc));if(action)e.append(action);return e;
  }
  function stats(items){
    const wrap=make("div","stats");
    for(const [label,value,desc] of items){
      const item=make("article","stat");item.append(make("small","",label),make("strong","",value));if(desc)item.append(make("p","",desc));wrap.append(item);
    }return wrap;
  }
  function closeMenu(){
    $("sidebar-navigation").classList.remove("open");$("menu-toggle").setAttribute("aria-expanded","false");
  }
  function setView(next){
    window.WyomingLearning.stop();
    view=next;
    $("page-title").textContent=titles[next];
    $("course-navigation").hidden=!language;
    $("nav-language").textContent=language?String(language.name||"Curso").toUpperCase():"CURSO";
    for(const n of nav){const active=n.dataset.view===(next==="lesson"?"journey":next);n.classList.toggle("active",active);if(active)n.setAttribute("aria-current","page");else n.removeAttribute("aria-current");}
    closeMenu();
  }
  function updateUrl(){
    const u=new URL(window.location.href);u.searchParams.delete("idioma");
    if(language)u.searchParams.set("idioma",language.slug||language.code||language.language_id);
    u.hash="";window.history.replaceState(null,"",u.href);
  }
  function safeLanguages(rows){
    const seen=new Set();
    return rows.filter(l=>{
      if(!A.validId(l?.language_id)||!["available","coming_soon"].includes(l.status)||seen.has(l.language_id))return false;
      seen.add(l.language_id);return true;
    }).sort((a,b)=>number(a.position)-number(b.position));
  }
  function normalizeLessonRows(rows,id){
    if(!Array.isArray(rows))throw new Error("invalid_lesson_response");
    return rows.filter(l=>l?.language_id===id&&A.validId(l.lesson_id)).sort((a,b)=>number(a.lesson_number)-number(b.lesson_number));
  }
  function languageRows(rows,id){
    if(!Array.isArray(rows))throw new Error("invalid_course_response");
    return rows.filter(r=>r?.language_id===id);
  }
  async function rpc(name,params){return A.read(A.db().rpc(name,params));}
  async function readCourse(id){
    const [lessons,levels,xp,bookmarks]=await Promise.all([
      rpc("get_my_course_lessons",{p_language_id:id}),
      rpc("get_my_level_progress",{p_language_id:id}),
      rpc("get_my_total_xp",{p_language_id:id}),
      rpc("get_my_bookmarks",{p_language_id:id})
    ]);
    if(xp===null||xp===undefined||!Number.isFinite(Number(xp)))throw new Error("invalid_xp_response");
    return {lessons:normalizeLessonRows(lessons,id),
      levels:languageRows(levels,id).sort((a,b)=>number(a.position)-number(b.position)),
      xp:number(xp),bookmarks:languageRows(bookmarks,id),activity:{}};
  }
  function showLanguages(){
    if(mutation)return;
    ++epoch;language=null;course=null;setView("languages");updateUrl();showNotice();busy(false);
    root.replaceChildren();
    const first=account.profile.full_name?.trim().split(/\s+/)[0]||"estudante";
    const available=account.languages.filter(isOpen).length;
    root.append(hero("YOUR LEARNING SPACE","Olá, "+first+"!",available?"Escolha um idioma e continue sua jornada de aprendizado. Seu progresso é independente em cada curso.":"Uma nova jornada começa aqui. Explore os idiomas da Wyoming School Global e acompanhe os próximos lançamentos."));
    root.append(heading("Escolha seu idioma","Seus cursos e os próximos lançamentos da escola."));
    const grid=make("div","language-grid");
    for(const l of account.languages){
      const card=make("article","language-card"+(l.has_access===true?" entitled":""));
      const top=make("div","language-top"),flag=make("span","flag",l.flag_emoji||"🌐");
      flag.setAttribute("aria-hidden","true");
      const status=l.status==="coming_soon"?badge("Em breve","soon"):isOpen(l)?badge("Seu curso","available"):l.has_access===true?badge("Acesso indisponível"):badge("Disponível","available");
      top.append(flag,status);
      const name=make("div");name.append(make("h3","",l.name||"Idioma"));
      if(l.native_name)name.append(make("p","native",l.native_name));
      card.append(top,name);
      if(l.description)card.append(make("p","desc",l.description));
      const actions=make("div","card-action");
      if(isOpen(l))actions.append(btn("Acessar curso ↗",()=>choose(l.language_id)));
      else if(l.status==="coming_soon")actions.append(make("p","muted",l.has_access===true?"Incluído no seu plano. Aguardando o lançamento.":"Em preparação. Aguarde o lançamento."));
      else if(l.has_access===true)actions.append(make("p","muted","Verifique o status da sua matrícula para retomar o acesso."),link("Minha conta", "matricula.html"));
      else actions.append(link("Ver planos","matricula.html"));
      card.append(actions);grid.append(card);
    }
    root.append(grid);
    if(!account.languages.length)root.append(empty("Nenhum idioma exibido","A escola está preparando o catálogo de cursos. Atualize mais tarde."));
    root.append(pane("Minhas matrículas",account.enrollments.some(e=>e.status==="active")?"Acompanhe seus planos, pagamentos e acessos na sua conta.":"Você ainda não possui matrícula ativa. Consulte os planos quando as matrículas forem abertas.",link("Minha conta e planos ↗","matricula.html")));
  }
  function courseError(id,error){
    course=null;busy(false);showNotice(A.errorText(error),true);
    root.replaceChildren(pane("Não foi possível carregar este curso","Atualize a conta para verificar novamente sua matrícula e o acesso ao idioma.",btn("Atualizar acesso",()=>loadAccount(id))));
  }
  async function choose(id){
    if(!account||loadingAccount||mutation)return;
    const selected=account.languages.find(l=>l.language_id===id);
    if(!isOpen(selected)){showLanguages();showNotice("Este idioma ainda não está liberado para sua conta.",true);return;}
    const ticket=++epoch;
    language=selected;course=null;setView("overview");updateUrl();showNotice();loading();
    try{
      const data=await readCourse(id);
      if(ticket!==epoch)return;
      course=data;renderOverview();
    }catch(error){if(ticket===epoch)courseError(id,error);}
  }
  function levelCards(){
    const list=make("div","level-list");
    for(const row of course.levels){
      const e=make("article","level"),top=make("div","level-top");
      top.append(make("h3","",(row.level_code?row.level_code+" — ":"")+(row.level_title||"Nível")),
        badge(fmt(row.completed_lessons)+" concluídas"));
      const planned=row.planned_lessons!==null&&row.planned_lessons!==undefined&&number(row.planned_lessons)>0;
      const p=percent(planned?row.progress_percent:row.published_progress_percent);
      const track=make("div","progress-track"),fill=make("div","progress-fill");
      track.setAttribute("role","progressbar");track.setAttribute("aria-label","Progresso do nível");track.setAttribute("aria-valuemin","0");track.setAttribute("aria-valuemax","100");track.setAttribute("aria-valuenow",String(p));
      fill.style.width=p+"%";track.append(fill);
      e.append(top,track,make("p","",fmt(p)+"% das aulas "+(planned?"planejadas":"publicadas")+" · "+fmt(row.published_lessons)+" publicadas"+(planned?" de "+fmt(row.planned_lessons)+" planejadas":"")));
      list.append(e);
    }
    if(!list.children.length)list.append(empty("Trilha em preparação","Os níveis do curso aparecerão quando forem publicados."));
    return list;
  }
  function lessonStatus(l){
    if(l.progress_status==="completed")return ["Concluída","available"];
    if(l.can_access!==true)return ["Bloqueada",""];
    return l.progress_status==="in_progress"?["Em andamento","available"]:["Disponível","available"];
  }
  function lessonCard(l,favoriteOnly=false){
    const card=make("article","lesson"),info=make("div","lesson-info"),actions=make("div","lesson-actions");
    const title=l.title||l.lesson_title||"Aula",sub=l.subtitle||l.lesson_subtitle||"";
    info.append(make("small","",["Aula "+l.lesson_number,l.level_code,l.module_title].filter(Boolean).join(" · ")),make("h3","",title));
    if(sub)info.append(make("p","",sub));
    const [status,cls]=lessonStatus(l);actions.append(badge(status,cls));
    if(l.can_access===true&&A.validId(l.lesson_id)){
      const isFavorite=favoriteOnly||l.is_bookmarked===true||course.bookmarks.some(b=>b.lesson_id===l.lesson_id);
      const favorite=btn(isFavorite?"♥ Favorito":"♡ Favoritar",()=>toggleBookmark(l.lesson_id),"outline");
      favorite.disabled=mutation;favorite.setAttribute("aria-pressed",String(isFavorite));actions.append(favorite);
      const action=l.progress_status==="completed"?"Revisar aula":l.progress_status==="in_progress"?"Continuar aula":"Iniciar aula";
      actions.append(btn(action,()=>openLesson(l.lesson_id,view==="favorites"?"favorites":"journey")));
      const meta=[l.duration_min&&l.duration_max?l.duration_min+"–"+l.duration_max+" min":null,l.best_score!=null?"Melhor nota: "+fmt(l.best_score)+"%":null].filter(Boolean).join(" · ");
      if(meta)info.append(make("p","lesson-meta",meta));
      card.append(info,actions);
    }else{card.append(info,actions);}
    return card;
  }
  function renderOverview(){
    busy(false);root.replaceChildren();
    const completed=course.lessons.filter(l=>l.progress_status==="completed").length;
    const next=course.lessons.find(l=>l.can_access===true&&l.progress_status!=="completed");
    root.append(hero((language.flag_emoji||"")+" "+(language.native_name||language.name||"").toUpperCase(),language.name||"Seu curso",next?"Continue pela aula "+next.lesson_number+": "+next.title+".":"Acompanhe sua trilha e os conteúdos publicados deste idioma.",btn("Explorar minha jornada ↗",()=>navigate("journey"))));
    root.append(stats([["Aulas publicadas",fmt(course.lessons.length)],["Aulas concluídas",fmt(completed)],["XP neste idioma",fmt(course.xp)]]));
    root.append(heading("Seu progresso por nível","Cada curso tem sua própria trilha.",btn("Ver progresso",()=>navigate("progress"),"outline")),levelCards());
    if(next)root.append(heading("Próxima aula","Continue de onde parou e avance na sua jornada."),lessonCard(next));
    root.append(pane("Outros idiomas","Troque de idioma a qualquer momento. Seus dados de aprendizado permanecem separados.",btn("Meus idiomas",showLanguages,"outline")));
  }
  function renderProgress(){
    busy(false);root.replaceChildren(heading("Seu progresso em "+language.name,"Notas e experiência são específicas deste idioma."),
      stats([["Aulas concluídas",fmt(course.lessons.filter(l=>l.progress_status==="completed").length)],["Em andamento",fmt(course.lessons.filter(l=>l.progress_status==="in_progress").length)],["XP acumulado",fmt(course.xp)]]),heading("Níveis do curso"),levelCards());
  }
  function renderJourney(){
    busy(false);root.replaceChildren(heading("Trilha de "+language.name,"Explore os módulos e as aulas publicadas."));
    const bar=make("div","filter-bar"),search=make("input"),filter=make("select"),list=make("div");
    search.type="search";search.placeholder="Buscar aula ou módulo";search.setAttribute("aria-label","Buscar aula ou módulo");
    filter.setAttribute("aria-label","Filtrar aulas");
    for(const [value,txt] of [["all","Todas as aulas"],["open","Disponíveis"],["completed","Concluídas"],["locked","Bloqueadas"]]){const o=make("option","",txt);o.value=value;filter.append(o);}
    filter.value="all";bar.append(search,filter);root.append(bar,list);
    function draw(){
      list.replaceChildren();const q=search.value.trim().toLocaleLowerCase("pt-BR");
      const filtered=course.lessons.filter(l=>{
        const match=[l.title,l.subtitle,l.module_title,l.level_title,l.lesson_number].join(" ").toLocaleLowerCase("pt-BR").includes(q);
        const complete=l.progress_status==="completed";
        return match&&(filter.value==="all"||(filter.value==="open"&&l.can_access===true&&!complete)||(filter.value==="completed"&&complete)||(filter.value==="locked"&&l.can_access!==true&&!complete));
      });
      const groups=new Map();
      for(const l of filtered){
        const key=l.level_id+"|"+l.module_id;
        if(!groups.has(key))groups.set(key,{label:l.level_code||l.level_title,title:l.module_title,lessons:[]});
        groups.get(key).lessons.push(l);
      }
      for(const group of groups.values()){
        const section=make("section","module"),items=make("div","lesson-list");
        section.append(make("p","eyebrow",group.label||"Nível"),make("h3","",group.title||"Módulo"));
        group.lessons.forEach(l=>items.append(lessonCard(l)));section.append(items);list.append(section);
      }
      if(!filtered.length)list.append(empty(course.lessons.length?"Nenhuma aula encontrada":"Nenhuma aula publicada",course.lessons.length?"Altere a busca ou o filtro.":"A trilha será preenchida conforme a publicação dos conteúdos."));
    }
    search.addEventListener("input",draw);filter.addEventListener("change",draw);draw();
  }
  function renderFavorites(){
    busy(false);root.replaceChildren(heading("Seus favoritos em "+language.name,"As aulas salvas de outros idiomas ficam nas respectivas trilhas."));
    const list=make("div","lesson-list");
    for(const f of course.bookmarks){
      const row=course.lessons.find(l=>l.lesson_id===f.lesson_id)||f;
      list.append(lessonCard(row,true));
    }
    root.append(list);
    if(!course.bookmarks.length)root.append(empty("Nenhum favorito ainda","Salve aulas disponíveis usando o coração em Minha jornada."));
  }
  // O contexto expira ao trocar de idioma, tela ou sessão.
  // Um RPC que já iniciou não pode alterar a interface de outro curso ao retornar.
  function learningContext(ticket,id,backView="journey"){
    const selected=language;
    const active=()=>ticket===epoch&&!!account&&language?.language_id===id&&isOpen(language);
    async function write(name,args,sync=false){
      if(!active()||mutation)throw new Error("inactive_learning_context");
      mutation=true;
      try{
        const response=await rpc(name,args);
        if(sync&&active()){
          try{const fresh=await readCourse(id);if(active())course=fresh;}
          catch(error){if(active())showNotice("Operação confirmada. Atualize para sincronizar o progresso.",true);}
        }
        return response;
      }finally{mutation=false;}
    }
    return Object.freeze({language:selected,active,busy:()=>mutation,
      rpc:(name,args)=>{if(!active())throw new Error("inactive_learning_context");return rpc(name,args);},
      write,back:()=>{if(active())navigate(backView);}
    });
  }
  function openLesson(id,backView){
    if(!account||!course||!isOpen(language)||mutation||loadingAccount)return;
    const lesson=course.lessons.find(l=>l.lesson_id===id);
    if(!lesson||lesson.can_access!==true||lesson.language_id!==language.language_id){showNotice("Esta aula ainda não foi liberada.",true);return;}
    const ticket=++epoch;setView("lesson");showNotice();
    window.WyomingLearning.lesson(root,lesson,learningContext(ticket,language.language_id,backView));
  }
  function loadCertificates(ticket){
    const id=language.language_id;
    window.WyomingGlobalCertificates.student(root,{...learningContext(ticket,id),userId:account.user.id,languageId:id,languageName:language.name});
  }
  function showCertificateArchive(){
    if(!account||loadingAccount||mutation)return;
    const ticket=++epoch;language=null;course=null;setView("certificate_archive");updateUrl();showNotice();
    const userId=account.user.id;
    window.WyomingGlobalCertificates.student(root,{userId,languageId:null,active:()=>ticket===epoch&&account?.user.id===userId,busy:()=>mutation});
  }
  function navigate(next){
    if(!account||loadingAccount||mutation)return;
    if(next==="languages"){showLanguages();return;}
    if(next==="certificate_archive"){showCertificateArchive();return;}
    if(!language||!course||!isOpen(language)||!Object.hasOwn(titles,next)||next==="lesson")return;
    const ticket=++epoch;setView(next);showNotice();
    if(next==="overview")renderOverview();
    else if(next==="journey")renderJourney();
    else if(next==="progress")renderProgress();
    else if(next==="favorites")renderFavorites();
    else if(next==="review")window.WyomingLearning.review(root,learningContext(ticket,language.language_id));
    else if(next==="assessments")window.WyomingLearning.assessments(root,learningContext(ticket,language.language_id));
    else if(next==="certificates")loadCertificates(ticket);
  }
  async function toggleBookmark(lessonId){
    if(mutation||!course||!isOpen(language))return;
    const lesson=course.lessons.find(l=>l.lesson_id===lessonId);
    if(!lesson||lesson.can_access!==true)return;
    mutation=true;const id=language.language_id,localCourse=course;
    showNotice("Atualizando seus favoritos…");
    try{
      await rpc("toggle_lesson_bookmark",{p_lesson_id:lessonId});
      const [lessons,bookmarks]=await Promise.all([rpc("get_my_course_lessons",{p_language_id:id}),rpc("get_my_bookmarks",{p_language_id:id})]);
      if(course!==localCourse||language?.language_id!==id)return;
      course.lessons=normalizeLessonRows(lessons,id);course.bookmarks=languageRows(bookmarks,id);
      mutation=false;
      if(["overview","journey","favorites"].includes(view))navigate(view);
      showNotice("Favoritos atualizados.");
    }catch(error){if(course===localCourse)showNotice(A.errorText(error),true);}
    finally{mutation=false;}
  }
  async function loadAccount(preferredId=null){
    if(loadingAccount||mutation)return;
    loadingAccount=true;window.WyomingLearning.stop();++epoch;account=null;language=null;course=null;
    $("app").hidden=true;$("gate").hidden=false;$("retry-account").hidden=true;$("gate-message").textContent="Verificando sua conta…";
    try{
      const user=await A.user();
      if(!user){A.go("acesso.html",{modo:"login"});return;}
      const profile=await A.profile(user);
      if(profile.role==="admin"){A.go("admin.html");return;}
      const [languages,enrollments]=await Promise.all([A.myLanguages(),A.enrollments()]);
      account={user,profile,languages:safeLanguages(languages),enrollments};
      const name=profile.full_name?.trim()||"Estudante";
      $("student-name").textContent=name;
      $("initials").textContent=name.split(/\s+/).slice(0,2).map(n=>n[0]).join("").toUpperCase();
      const total=account.languages.filter(isOpen).length;
      const status=$("account-status");
      status.textContent=total?total+" "+(total===1?"idioma liberado":"idiomas liberados"):enrollments.some(e=>e.status==="active")?"Matrícula ativa":"Sem matrícula ativa";
      status.className="status-chip"+(total?" available":"");
      $("gate").hidden=true;$("app").hidden=false;
      const query=new URL(window.location.href).searchParams.get("idioma");
      const requested=account.languages.find(l=>l.language_id===preferredId||(query&&(l.slug===query||l.code===query||l.language_id===query)));
      loadingAccount=false;
      if(isOpen(requested))await choose(requested.language_id);
      else{showLanguages();if(requested||query)showNotice("O idioma solicitado ainda não está liberado para sua conta.",true);}
    }catch(error){
      account=null;$("app").hidden=true;$("gate").hidden=false;
      $("gate-message").textContent=A.errorText(error);$("retry-account").hidden=false;
    }finally{loadingAccount=false;}
  }
  for(const n of nav)n.addEventListener("click",()=>navigate(n.dataset.view));
  $("menu-toggle").addEventListener("click",()=>{const open=$("sidebar-navigation").classList.toggle("open");$("menu-toggle").setAttribute("aria-expanded",String(open));});
  $("retry-account").addEventListener("click",()=>loadAccount());
  $("refresh").addEventListener("click",()=>loadAccount(language?.language_id));
  $("logout").addEventListener("click",async()=>{
    if(mutation)return;
    window.WyomingLearning.stop();
    const button=$("logout");button.disabled=true;
    ++epoch;
    try{await A.read(A.db().auth.signOut());account=null;language=null;course=null;$("app").hidden=true;A.go("acesso.html",{modo:"login"});}
    catch(error){showNotice(A.errorText(error),true);button.disabled=false;}
  });
  loadAccount();
})();
