/* Wyoming Practice — quiz engine and browser UI. No API or account required. */
(function(root){
'use strict';
const MODES={
  mixed:{title:'Desafio misto',desc:'Alterne entre tradução, áudio e expressões.',icon:'shuffle',label:'Misto'},
  enpt:{title:'Inglês → Português',desc:'Descubra o significado em português.',icon:'translate',label:'Tradução'},
  pten:{title:'Português → Inglês',desc:'Escolha a palavra correta em inglês.',icon:'translate',label:'Tradução inversa'},
  listening:{title:'Listening',desc:'Ouça e identifique a palavra em inglês.',icon:'sound',label:'Escuta'},
  complete:{title:'Complete a expressão',desc:'Encontre a palavra que falta.',icon:'complete',label:'Expressões'}
};
const practiceIcons={shuffle:'<path d="M3 6h3c6 0 6 12 12 12h3m-3-3 3 3-3 3M3 18h3c6 0 6-12 12-12h3m-3-3 3 3-3 3"/>',translate:'<path d="M3 5h11M8 3v2m-3 3c1 3 4 6 8 8m-2-11c-1 5-4 9-8 11m11 5 4-11 4 11m-6-4h4"/>',sound:'<path d="M3 9v6h4l5 4V5L7 9zM16 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>',complete:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 10h4m4 0h2m-10 5h10"/>'};
const icon=n=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+practiceIcons[n]+'</svg>';
const canon=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’‘]/g,"'").trim();
const sameTranslation=(a,b)=>{
  const parts=x=>canon(x).replace(/\([^)]*\)/g,'').split(/\s+ou\s+|[,;\/]/).map(s=>s.trim()).filter(Boolean);
  const aa=parts(a),bb=parts(b);return aa.some(x=>bb.includes(x))||canon(a)===canon(b);
};
function shuffle(list,rng=Math.random){const a=[...list];for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
const tokens=s=>Array.from(String(s).matchAll(/[A-Za-zÀ-ÖØ-öø-ÿ]+(?:['’][A-Za-z]+)?/g));
const clozeEligible=w=>w.category==='Expressões'&&tokens(w.en).length>=2;
function eligibleWords(list,settings){return list.filter(w=>(!settings.category||w.category===settings.category)&&(!settings.level||w.level===settings.level)&&(!settings.savedOnly||(settings.savedIds||[]).includes(w.id))&&(settings.mode!=='complete'||clozeEligible(w)))}
const stopWords=new Set(['a','an','the','to','of','in','on','is','are','am','you','it','your','i','my','and','for','me','we','at','be','up']);
function clozePart(w){const ts=tokens(w.en);if(ts.length<2)return null;const candidates=ts.filter(t=>!stopWords.has(canon(t[0]))&&t[0].length>=3);const t=(candidates.length?candidates:ts).at(-1);return {answer:t[0],prompt:w.en.slice(0,t.index)+'_____'+w.en.slice(t.index+t[0].length)}}
function questionFor(target,type,universe,rng=Math.random){
  let correct,prompt,options=[],instruction,clue='';
  const close=shuffle(universe.filter(w=>w.id!==target.id&&w.category===target.category&&w.level===target.level),rng);
  const similar=shuffle(universe.filter(w=>w.id!==target.id&&w.category===target.category),rng);
  const sameLevel=shuffle(universe.filter(w=>w.id!==target.id&&w.level===target.level),rng);
  const fallback=shuffle(universe.filter(w=>w.id!==target.id),rng);
  const push=x=>{if(x&&!options.some(o=>canon(o)===canon(x)))options.push(x)};
  if(type==='complete'){
    const part=clozePart(target);if(!part)return null;correct=part.answer;prompt=part.prompt;clue=target.pt;instruction='Complete a expressão em inglês.';
    push(correct);
    const expr=shuffle(universe.filter(w=>w.id!==target.id&&clozeEligible(w)),rng);
    for(const w of expr){const p=clozePart(w);if(p&&canon(p.answer)!==canon(correct))push(p.answer);if(options.length>=4)break}
  }else{
    const reverse=type==='pten',listening=type==='listening';
    correct=reverse||listening?target.en:target.pt;
    prompt=listening?'':reverse?target.pt:target.en;
    instruction=listening?'Qual palavra ou expressão você ouviu?':reverse?'Como se diz em inglês?':'Qual é a tradução em português?';
    push(correct);
    for(const w of [...close,...similar,...sameLevel,...fallback]){
      // Avoid duplicate or equivalent translations as options.
      if(!listening && sameTranslation(w.pt,target.pt))continue;
      const value=reverse||listening?w.en:w.pt;
      if(!reverse&&!listening&&options.some(o=>sameTranslation(o,value)))continue;
      push(value);if(options.length>=4)break;
    }
  }
  if(options.length!==4)return null;
  options=shuffle(options,rng);
  return {word:target,type,instruction,prompt,clue,options,correct:options.findIndex(o=>canon(o)===canon(correct))};
}
function buildQuiz(universe,settings,rng=Math.random){
 const pool=eligibleWords(universe,settings),desired=Math.min(Number(settings.count)||10,pool.length);
 if(!desired)return [];
 const order=shuffle(pool,rng),used=new Set(),result=[];
 const supported=['enpt','pten','listening'];
 if(settings.audioAvailable===false)supported.splice(supported.indexOf('listening'),1);
 if(pool.some(clozeEligible))supported.push('complete');
 const rotation=shuffle(supported,rng);
 for(let i=0;i<desired;i++){
   let type=settings.mode==='mixed'?rotation[i%rotation.length]:settings.mode;
   let candidates=order.filter(w=>!used.has(w.id)&&(type!=='complete'||clozeEligible(w)));
   if(!candidates.length&&settings.mode==='mixed'){type=rotation.find(m=>m!=='complete')||'enpt';candidates=order.filter(w=>!used.has(w.id))}
   let q=null;
   for(const target of candidates){q=questionFor(target,type,universe,rng);if(q){used.add(target.id);break}}
   if(q)result.push(q);
 }
 return result;
}
function grade(answers,total){
 const correct=answers.filter(a=>a.status==='correct').length,incorrect=answers.filter(a=>a.status==='incorrect').length,skipped=answers.filter(a=>a.status==='skipped').length;
 let streak=0,bestStreak=0;
 for(const a of answers){streak=a.status==='correct'?streak+1:0;bestStreak=Math.max(bestStreak,streak)}
 return {correct,incorrect,skipped,streak,bestStreak,score:total?Math.round(correct/total*100):0};
}
const engine={MODES,canon,shuffle,clozeEligible,eligibleWords,questionFor,buildQuiz,grade};
if(typeof module!=='undefined'&&module.exports){module.exports=engine;return}
if(!root.document)return;

const area=()=>document.querySelector('#contentView');
const state={screen:'setup',settings:{mode:'mixed',level:'',category:'',count:10,savedOnly:false},session:null};
const storageKey='wyoming-practice-history-v1';
let history=[];try{const raw=JSON.parse(localStorage.getItem(storageKey)||'[]');if(Array.isArray(raw))history=raw.filter(x=>x&&Number.isInteger(x.correct)&&Number.isInteger(x.total)&&x.total>0&&x.correct>=0&&x.correct<=x.total&&Number.isFinite(x.score)).slice(0,20)}catch{}
const audioAvailable=()=>('speechSynthesis'in window)&&('SpeechSynthesisUtterance'in window)&&(speechSynthesis.getVoices().length===0||speechSynthesis.getVoices().some(v=>v.lang.replace('_','-').toLowerCase()==='en-us'));
const settings=()=>({...state.settings,savedIds:[...favorites],audioAvailable:audioAvailable()});
const available=()=>eligibleWords(words,settings());
const esc=safe;
const percent=n=>Math.round(n)+'%';
const number=n=>Number(n).toLocaleString('pt-BR');
const safeDate=d=>{const date=new Date(d);return Number.isNaN(date.getTime())?'':date.toLocaleDateString('pt-BR',{day:'2-digit',month:'short'})};
function scrollToPractice(){window.scrollTo({top:0,behavior:'instant'})}
function stopAudio(){if('speechSynthesis'in window)speechSynthesis.cancel()}
function setScreen(screen,focus=false){stopAudio();state.screen=screen;render();if(focus){requestAnimationFrame(()=>{const prompt=area().querySelector('[data-wp-focus]');prompt?.focus({preventScroll:true});scrollToPractice()})}}
function render(){if(state.screen==='question'&&state.session)renderQuestion();else if(state.screen==='result'&&state.session)renderResult();else renderSetup()}
function open(){render()}
function setupSummary(){
 const pool=available(),count=Math.min(state.settings.count,pool.length),mode=state.settings.mode;
 let message=pool.length?number(pool.length)+' '+(pool.length===1?'entrada disponível':'entradas disponíveis')+'. '+count+' '+(count===1?'questão':'questões')+' nesta sessão.':'Nenhuma entrada para estes filtros. Selecione outra categoria ou nível.';
 if(mode==='listening'&&!audioAvailable())message='A voz em inglês americano não está disponível neste navegador. Escolha outro modo.';
 return {message,count,disabled:!pool.length||(mode==='listening'&&!audioAvailable())}
}
function renderSetup(){
 const cats=[...new Set(words.map(w=>w.category))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
 const best=history.length?Math.max(...history.map(h=>h.score)):null;
 const answered=history.reduce((a,h)=>a+h.total,0);
 const active=state.session&&!state.session.stored&&state.session.index<state.session.questions.length;
 const {message,disabled}=setupSummary();
 area().innerHTML='<div class="wp-layout">'+
 '<div class="wp-main"><div class="wp-intro"><div><h3>Escolha seu desafio</h3><p>Exercícios gerados a partir do dicionário da Wyoming Library.</p></div></div>'+
 '<button class="wp-daily-link" data-view="daily"><span data-icon="calendar">'+svg('calendar')+'</span><span><strong>Daily Challenge</strong><small>10 questões por dia. Construa sua sequência.</small></span><b>Participar</b></button>'+
 (active?'<div class="wp-resume"><div><strong>Você tem uma sessão pausada</strong><span>Questão '+(state.session.index+1)+' de '+state.session.questions.length+'</span></div><button class="wp-primary" data-wp="resume">Continuar</button></div>':'')+
 '<div class="wp-mode-grid" role="group" aria-label="Modo de prática">'+Object.entries(MODES).map(([key,m])=>'<button class="wp-mode '+(state.settings.mode===key?'selected':'')+'" data-wp-mode="'+key+'" aria-pressed="'+(state.settings.mode===key)+'"><span class="wp-mode-icon">'+icon(m.icon)+'</span><span class="wp-mode-text"><strong>'+esc(m.title)+'</strong><small>'+esc(m.desc)+'</small></span><span class="wp-mode-check" aria-hidden="true"></span></button>').join('')+'</div></div>'+
 '<div class="wp-history"><div class="wp-history-heading"><h3>Seu histórico</h3><span>Salvo neste dispositivo</span></div>'+
 '<div class="wp-history-stats"><div><strong>'+number(history.length)+'</strong><span>Sessões recentes</span></div><div><strong>'+(best===null?'—':percent(best))+'</strong><span>Melhor resultado</span></div><div><strong>'+number(answered)+'</strong><span>Questões recentes</span></div></div>'+
 (history.length?'<div class="wp-history-list">'+history.slice(0,5).map(h=>'<div><span><strong>'+esc(h.label||'Prática')+'</strong><small>'+esc(h.category||'Todas as categorias')+' · '+esc(h.level||'Todos os níveis')+' · '+safeDate(h.date)+'</small></span><b>'+number(h.correct)+'/'+number(h.total)+'</b><span class="tag">'+percent(h.score)+'</span></div>').join('')+'</div>':'<p class="wp-empty-history">Seu primeiro resultado aparecerá aqui ao concluir um desafio.</p>')+'</div>'+
 '<section class="wp-settings"><h3>Configurar sessão</h3><label>Categoria<select id="wpCategory"><option value="">Todas as categorias</option>'+cats.map(c=>'<option value="'+esc(c)+'" '+(state.settings.category===c?'selected':'')+'>'+esc(c)+'</option>').join('')+'</select></label>'+
 '<label>Nível<select id="wpLevel"><option value="">Todos os níveis</option>'+['A1','A2','B1','B2'].map(l=>'<option '+(state.settings.level===l?'selected':'')+'>'+l+'</option>').join('')+'</select></label>'+
 '<label>Número de questões<select id="wpCount">'+[5,10,15,20].map(n=>'<option value="'+n+'" '+(n===state.settings.count?'selected':'')+'>'+n+' questões</option>').join('')+'</select></label>'+
 '<label class="wp-check"><input type="checkbox" id="wpSaved" '+(state.settings.savedOnly?'checked':'')+'> Somente palavras salvas</label>'+
 '<p id="wpAvailability" role="status">'+esc(message)+'</p><button class="wp-primary wp-start" data-wp="start" '+(disabled?'disabled':'')+'>'+(active?'Iniciar nova sessão':'Começar desafio')+'</button><p class="wp-privacy">Não precisa de conta. Seu histórico permanece neste navegador.</p></section></div>';
}
function begin(questions,config,review=false){
 if(!questions.length){toast('Não há questões suficientes para este desafio. Altere os filtros.');return}
 state.session={questions,index:0,answers:[],config:{...config},review,answered:false,selected:-1,skipped:false,startedAt:Date.now(),stored:false};setScreen('question',true);
}
function start(){const conf=settings();if(conf.mode==='listening'&&!audioAvailable()){toast('O áudio não está disponível neste navegador.');return}begin(buildQuiz(words,conf),conf)}
const current=()=>state.session?.questions[state.session.index];
function renderQuestion(){
 const s=state.session,q=current(),stats=grade(s.answers,s.questions.length),num=s.index+1,answered=s.answered;
 const status=answered?s.answers.at(-1)?.status:null;
 const prompt=answered&&q.type==='listening'?q.word.en:(q.type==='listening'?'Escute a pronúncia':q.prompt);
 const optionLabel=['A','B','C','D'];
 area().innerHTML='<div class="wp-session"><div class="wp-progress-head"><div><span class="wp-session-label">'+(s.review?'REVISÃO':esc(MODES[s.config.mode]?.title||'Desafio'))+'</span><strong>Questão '+num+' de '+s.questions.length+'</strong></div><button class="wp-secondary" data-wp="pause">Pausar</button></div>'+
 '<div class="wp-progress" role="progressbar" aria-label="Progresso da sessão" aria-valuemin="0" aria-valuemax="'+s.questions.length+'" aria-valuenow="'+s.answers.length+'"><span style="width:'+s.answers.length/s.questions.length*100+'%"></span></div>'+
 '<div class="wp-score-strip"><span>Acertos <b>'+stats.correct+'</b></span><span>Sequência <b>'+stats.streak+'</b></span><span class="wp-spacer"></span><span class="tag">'+esc(q.word.level)+'</span><span>'+esc(q.word.category)+'</span></div>'+
 '<div class="wp-question-card"><p class="wp-question-instruction">'+esc(q.instruction)+'</p><h3 tabindex="-1" data-wp-focus class="'+(q.type==='listening'&&!answered?'wp-listening-title':'')+'">'+esc(prompt)+'</h3>'+
 (q.clue?'<p class="wp-clue">'+esc(q.clue)+'</p>':'')+
 (q.type==='listening'?'<div class="wp-audio-row"><button class="wp-audio" data-wp="listen" aria-label="Reproduzir áudio">'+icon('sound')+' Ouvir áudio</button><button class="wp-secondary" data-wp="slow">Ouvir devagar</button></div>':'')+
 '<div class="wp-options" role="group" aria-label="Alternativas">'+q.options.map((o,i)=>{let cls='';if(answered){if(i===q.correct)cls=' correct';else if(i===s.selected)cls=' incorrect'}return '<button class="wp-option'+cls+'" data-wp-answer="'+i+'" '+(answered?'disabled':'')+'><span class="wp-option-letter">'+optionLabel[i]+'</span><span>'+esc(o)+'</span>'+(answered&&i===q.correct?'<span class="wp-option-mark">✓</span>':answered&&i===s.selected?'<span class="wp-option-mark">×</span>':'')+'</button>'}).join('')+'</div>'+
 (answered?'<div class="wp-feedback '+(status==='correct'?'success':status==='skipped'?'neutral':'error')+'" role="status"><div><strong>'+(status==='correct'?'Muito bem!':status==='skipped'?'Questão pulada.':'Vamos aprender com essa!')+'</strong><p><b>'+esc(q.word.en)+'</b> · '+esc(q.word.pt)+'<br><span>'+esc(q.word.pron)+'</span></p></div><button class="wp-secondary" data-wp="listen">'+icon('sound')+' Ouvir</button></div>':'')+
 '<div class="wp-question-actions">'+(answered?'<span>'+s.answers.length+' de '+s.questions.length+' concluídas</span><button class="wp-primary" data-wp="next" id="wpNext">'+(num===s.questions.length?'Ver resultado':'Próxima questão')+'</button>':'<button class="wp-text-button" data-wp="skip">Pular questão</button><span>Escolha uma alternativa</span>')+'</div></div></div>';
}
function answer(i,skip=false){
 const s=state.session,q=current();if(!s||!q||s.answered||(!skip&&(!Number.isInteger(i)||i<0||i>=q.options.length)))return;
 const status=skip?'skipped':i===q.correct?'correct':'incorrect';
 stopAudio();s.answered=true;s.selected=skip?-1:i;s.skipped=skip;s.answers.push({question:q,selected:s.selected,status});
 renderQuestion();requestAnimationFrame(()=>document.querySelector('#wpNext')?.focus({preventScroll:true}));
}
function next(){
 const s=state.session;if(!s?.answered)return;
 if(s.index===s.questions.length-1){finish();return}
 s.index++;s.answered=false;s.selected=-1;s.skipped=false;setScreen('question',true);
}
function finish(){
 const s=state.session;if(!s||s.answers.length!==s.questions.length)return;
 if(!s.stored){const stats=grade(s.answers,s.questions.length);history.unshift({date:new Date().toISOString(),label:s.review?'Revisão de erros':MODES[s.config.mode]?.title||'Desafio',category:s.config.category,level:s.config.level,total:s.questions.length,correct:stats.correct,score:stats.score});history=history.slice(0,20);try{localStorage.setItem(storageKey,JSON.stringify(history))}catch{}s.stored=true}
 setScreen('result',true);
}
function renderResult(){
 const s=state.session,g=grade(s.answers,s.questions.length),missed=s.answers.filter(a=>a.status!=='correct'),title=g.score===100?'Perfect score!':g.score>=70?'Great job!':'Keep going!';
 area().innerHTML='<div class="wp-result"><div class="wp-result-hero"><div class="wp-result-ring" style="--result:'+g.score+'%"><div><strong>'+g.score+'%</strong><small>DE ACERTO</small></div></div><div><span class="eyebrow">SESSÃO CONCLUÍDA</span><h3 tabindex="-1" data-wp-focus>'+title+'</h3><p>'+g.correct+' de '+s.questions.length+' questões corretas. '+(g.score===100?'Você acertou todas!':'Cada sessão é uma oportunidade de aprender.')+'</p></div></div>'+
 '<div class="wp-result-stats"><div><strong>'+g.correct+'</strong><span>Acertos</span></div><div><strong>'+g.incorrect+'</strong><span>Erros</span></div><div><strong>'+g.skipped+'</strong><span>Puladas</span></div><div><strong>'+g.bestStreak+'</strong><span>Maior sequência</span></div></div>'+
 '<div class="wp-result-actions">'+(missed.length?'<button class="wp-primary" data-wp="retry">Revisar '+missed.length+' '+(missed.length===1?'questão':'questões')+'</button>':'')+'<button class="'+(missed.length?'wp-secondary':'wp-primary')+'" data-wp="new">Novo desafio</button></div>'+
 '<div class="wp-review"><h3>Revisão da sessão</h3>'+s.answers.map((a,i)=>{const w=a.question.word;return '<article class="wp-review-row"><span class="wp-review-status '+a.status+'">'+(a.status==='correct'?'✓':a.status==='incorrect'?'×':'–')+'</span><div><strong>'+esc(w.en)+'</strong><span>'+esc(w.pt)+' · '+esc(w.pron)+'</span>'+(a.status==='incorrect'?'<small>Sua resposta: '+esc(a.question.options[a.selected])+'</small>':a.status==='skipped'?'<small>Questão pulada</small>':'')+'</div><button class="icon-btn" data-wp-review-audio="'+i+'" aria-label="Ouvir '+esc(w.en)+'">'+svg('sound')+'</button></article>'}).join('')+'</div></div>';
}
function retry(){
 const s=state.session,questions=s.answers.filter(a=>a.status!=='correct').map(a=>{const q=a.question,correct=q.options[q.correct],opts=shuffle(q.options);return {...q,options:opts,correct:opts.findIndex(o=>canon(o)===canon(correct))}});
 begin(questions,s.config,true);
}
function play(slow=false,button){const q=current();if(!q)return;const previous=rate;rate=slow?.75:1;try{speak(q.word.en,button)}finally{rate=previous}}
document.addEventListener('click',e=>{
 if(view!=='practice')return;const b=e.target.closest('button');if(!b||!area().contains(b))return;
 if(b.dataset.wpMode){state.settings.mode=b.dataset.wpMode;if(state.settings.mode==='complete'&&state.settings.category&&state.settings.category!=='Expressões')state.settings.category='Expressões';renderSetup();area().querySelector('[data-wp-mode="'+b.dataset.wpMode+'"]')?.focus();return}
 if(b.hasAttribute('data-wp-answer')){answer(Number(b.dataset.wpAnswer));return}
 if(b.hasAttribute('data-wp-review-audio')){const a=state.session.answers[Number(b.dataset.wpReviewAudio)];if(a)speak(a.question.word.en,b);return}
 const action=b.dataset.wp;
 if(action==='start')start();else if(action==='resume')setScreen('question',true);else if(action==='pause')setScreen('setup',true);else if(action==='skip')answer(-1,true);else if(action==='next')next();else if(action==='listen')play(false,b);else if(action==='slow')play(true,b);else if(action==='retry')retry();else if(action==='new'){state.session=null;setScreen('setup',true)}
});
document.addEventListener('change',e=>{
 if(view!=='practice'||state.screen!=='setup')return;const el=e.target;
 if(el.id==='wpCategory')state.settings.category=el.value;else if(el.id==='wpLevel')state.settings.level=el.value;else if(el.id==='wpCount')state.settings.count=Number(el.value);else if(el.id==='wpSaved')state.settings.savedOnly=el.checked;else return;
 updateAvailability();
});
function updateAvailability(){if(view!=='practice'||state.screen!=='setup')return;const availability=document.querySelector('#wpAvailability'),button=area().querySelector('[data-wp="start"]');if(!availability||!button)return;const {message,disabled}=setupSummary();availability.textContent=message;button.disabled=disabled;}
if('speechSynthesis'in window)speechSynthesis.addEventListener('voiceschanged',updateAvailability);
document.addEventListener('keydown',e=>{
 if(view!=='practice'||state.screen!=='question'||e.ctrlKey||e.metaKey||e.altKey||e.repeat||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
 if(!state.session.answered&&/^[1-4]$/.test(e.key)){e.preventDefault();answer(Number(e.key)-1)}
});
root.WyomingPractice={open,engine};
})(typeof window!=='undefined'?window:globalThis);
