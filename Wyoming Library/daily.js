/* Wyoming Daily Challenge — a deterministic daily edition, local progress, no server. */
(function(root){
'use strict';
const engine=typeof module!=='undefined'&&module.exports?require('./practice.js'):root.WyomingPractice.engine;
const ZONE='America/Belem',TOTAL=10,POOL_LIMIT=1000,DAY_MS=86400000,STORAGE='wyoming-daily-v1';
const dateFormatter=new Intl.DateTimeFormat('en-CA',{timeZone:ZONE,year:'numeric',month:'2-digit',day:'2-digit'});
const displayFormatter=new Intl.DateTimeFormat('pt-BR',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'});
function dateKey(now=new Date()){const p=Object.fromEntries(dateFormatter.formatToParts(now).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day}
function dayNumber(key){return Date.parse(key+'T00:00:00Z')/DAY_MS}
function shiftDate(key,offset){return new Date((dayNumber(key)+offset)*DAY_MS).toISOString().slice(0,10)}
function validDate(key){return /^\d{4}-\d{2}-\d{2}$/.test(key)&&Number.isFinite(dayNumber(key))&&shiftDate(key,0)===key}
function displayDate(key){return displayFormatter.format(new Date(key+'T00:00:00Z'))}
function nextReset(key){return Date.parse(shiftDate(key,1)+'T00:00:00-03:00')}
function countdown(ms){const s=Math.max(0,Math.ceil(ms/1000));return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':')}
function hash(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
function rng(seed){let x=seed>>>0;return()=>{x=(x+0x6D2B79F5)>>>0;let t=x;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296}}
function makeDaily(universe,key){
 if(!validDate(key))throw new Error('Invalid daily edition');
 const pool=universe.filter(w=>Number.isInteger(w.id)&&w.id<=POOL_LIMIT).sort((a,b)=>a.id-b.id);
 // Fixed seed and pool. Listening is optional feedback, not a mandatory question:
 // device-specific voice availability must never change the shared daily edition.
 const quiz=engine.buildQuiz(pool,{mode:'mixed',category:'',level:'',count:TOTAL,savedOnly:false,savedIds:[],audioAvailable:false},rng(hash('WYOMING-DAILY-1:'+key)));
 if(quiz.length!==TOTAL)throw new Error('Not enough vocabulary for the daily edition');
 return quiz;
}
function cleanRecords(raw){
 const records={};if(!raw||typeof raw!=='object')return records;
 for(const [date,r] of Object.entries(raw)){
  if(!validDate(date)||!r||!Array.isArray(r.answers)||r.answers.length>TOTAL||!r.answers.every(x=>Number.isInteger(x)&&x>=-1&&x<=3))continue;
  if(r.answers.length===TOTAL&&(!Number.isInteger(r.correct)||r.correct<0||r.correct>TOTAL))continue;
  const record={answers:[...r.answers],startedAt:typeof r.startedAt==='string'?r.startedAt:''};
  if(r.answers.length===TOTAL&&Number.isInteger(r.correct)&&r.correct>=0&&r.correct<=TOTAL){
   record.correct=r.correct;record.completedAt=typeof r.completedAt==='string'?r.completedAt:'';
  }
  records[date]=record;
 }
 return records;
}
function completed(r){return !!r&&r.answers.length===TOTAL&&Number.isInteger(r.correct)}
function stats(records,today){
 const dates=Object.keys(records).filter(k=>k<=today&&completed(records[k])).sort();
 const days=new Set(dates);let current=0,longest=0,run=0,last=null;
 for(const d of dates){run=last!==null&&dayNumber(d)-dayNumber(last)===1?run+1:1;longest=Math.max(longest,run);last=d}
 let cursor=days.has(today)?today:shiftDate(today,-1);
 while(days.has(cursor)){current++;cursor=shiftDate(cursor,-1)}
 return {current,longest,total:dates.length,best:dates.length?Math.max(...dates.map(d=>records[d].correct)):null,dates};
}
function resultFor(questions,answers){
 const details=answers.map((selected,i)=>({question:questions[i],selected,status:selected===-1?'skipped':selected===questions[i].correct?'correct':'incorrect'}));
 return {details,...engine.grade(details,questions.length)};
}
function shareText(key,questions,answers,streak){
 const g=resultFor(questions,answers),blocks=g.details.map(a=>a.status==='correct'?'🟩':a.status==='incorrect'?'🟥':'⬜').join('');
 return 'WYOMING DAILY CHALLENGE\n'+key.split('-').reverse().join('/')+' · '+g.correct+'/'+TOTAL+' ('+g.score+'%)\n'+blocks+'\n'+(streak?'Sequência: '+streak+' '+(streak===1?'dia':'dias')+'\n':'')+'Learn something new. Every day.';
}
const core={ZONE,TOTAL,dateKey,dayNumber,shiftDate,nextReset,countdown,validDate,makeDaily,cleanRecords,completed,stats,resultFor,shareText};
if(typeof module!=='undefined'&&module.exports){module.exports=core;return}
if(!root.document)return;
let records=Object.create(null),storageOK=true,edition=null,questions=[],screen='home',feedbackIndex=null,generatedError=false,shareFallback=false;
const content=()=>document.querySelector('#contentView');
const esc=safe;
function readStorage(){
 if(!storageOK)return;
 try{const raw=localStorage.getItem(STORAGE);if(raw!==null)records=cleanRecords(JSON.parse(raw));else if(storageOK)records={};}
 catch{storageOK=false}
}
function persist(){try{localStorage.setItem(STORAGE,JSON.stringify(records));storageOK=true}catch{storageOK=false;toast('Não foi possível salvar neste navegador. Mantenha a página aberta para preservar o progresso.')}}
function getRecord(){return records[edition]}
function refreshNav(){readStorage();const status=document.querySelector('#dailyNavStatus');if(status){const done=completed(records[dateKey()]);status.hidden=!done;status.setAttribute('aria-label','Desafio de hoje concluído')}}
function updateCountdown(){const el=document.querySelector('#dcCountdown');if(el&&edition)el.textContent=countdown(nextReset(edition)-Date.now())}
function refreshEdition(){
 const next=dateKey();if(next===edition&&questions.length===TOTAL)return false;
 edition=next;feedbackIndex=null;screen='home';shareFallback=false;generatedError=false;readStorage();
 try{questions=makeDaily(words,edition)}catch{questions=[];generatedError=true}
 refreshNav();return true;
}
function ensureCurrent(){
 if(dateKey()!==edition){refreshEdition();render();toast('Uma nova edição do Daily Challenge está disponível.');return false}
 return true;
}
function open(){if(!words.length){content().innerHTML='<div class="empty">Carregando o vocabulário…</div>';return}refreshEdition();readStorage();screen='home';feedbackIndex=null;render()}
function setScreen(s){screen=s;shareFallback=false;render();window.scrollTo({top:0,behavior:'instant'});requestAnimationFrame(()=>content().querySelector('[data-dc-focus]')?.focus({preventScroll:true}))}
function render(){if(generatedError){content().innerHTML='<div class="empty">Não foi possível gerar o desafio. Atualize a página para tentar novamente.</div>';return}if(screen==='question')renderQuestion();else if(screen==='result')renderResult();else renderHome();updateCountdown();refreshNav()}
function streakText(n){return n+' '+(n===1?'dia':'dias')}
function summaryStats(s){return '<div class="dc-stats"><div><span>Sequência atual</span><strong>'+s.current+' <small>'+(s.current===1?'dia':'dias')+'</small></strong><p>'+ (s.current?'Continue sua rotina de estudos.':'Comece sua sequência hoje.')+'</p></div><div><span>Maior sequência</span><strong>'+s.longest+' <small>'+(s.longest===1?'dia':'dias')+'</small></strong><p>Seu recorde de dias consecutivos.</p></div><div><span>Desafios concluídos</span><strong>'+s.total+'</strong><p>Uma conquista de cada vez.</p></div></div>'}
function calendar(s){let html='';const dayfmt=new Intl.DateTimeFormat('pt-BR',{timeZone:'UTC',weekday:'short'});for(let i=6;i>=0;i--){const k=shiftDate(edition,-i),date=new Date(k+'T00:00:00Z'),r=records[k],done=completed(r),active=!!r&&!done,cls=done?'done':active?'started':'empty-day';const stateText=done?'Concluído':active?'Iniciado':'Sem conclusão';html+='<div class="dc-day '+cls+' '+(i===0?'today':'')+'" aria-label="'+esc(displayDate(k)+' — '+stateText)+'"><span>'+esc(dayfmt.format(date).replace('.',''))+'</span><strong>'+date.getUTCDate()+'</strong><i aria-hidden="true">'+(done?'✓':active?'•':'–')+'</i></div>'}return '<section class="dc-panel"><div class="dc-panel-title"><h3>Últimos 7 dias</h3><span>'+(s.current?'Sequência de '+streakText(s.current):'Sua rotina começa hoje')+'</span></div><div class="dc-calendar">'+html+'</div><p class="dc-calendar-key"><span><i class="dc-key done"></i>Concluído</span><span><i class="dc-key started"></i>Iniciado</span><span><i class="dc-key empty-day"></i>Sem conclusão</span></p></section>'}
function historyPanel(s){const dates=s.dates.slice(-7).reverse();return '<section class="dc-panel dc-history"><div class="dc-panel-title"><h3>Desafios recentes</h3><span>Seu resultado</span></div>'+(dates.length?dates.map(k=>'<div class="dc-history-row"><span><strong>'+esc(displayDate(k))+'</strong><small>'+ (k===edition?'Edição de hoje':'Edição concluída')+'</small></span><b>'+records[k].correct+'/'+TOTAL+'</b><span class="tag">'+records[k].correct*10+'%</span></div>').join(''):'<p class="dc-empty">Nenhum desafio concluído ainda. Seu primeiro resultado aparecerá aqui.</p>')+'</section>'}
function renderHome(){
 const r=getRecord(),done=completed(r),started=!!r&&!done,s=stats(records,edition);
 const btn=done?'Ver meu resultado':started?'Continuar desafio':'Começar desafio',message=done?'Você já concluiu a edição de hoje. Volte amanhã para um novo desafio.':started?r.answers.length+' de '+TOTAL+' questões respondidas. Continue de onde parou.':'A mesma edição para todos: traduções, expressões e vocabulário em inglês.';
 content().innerHTML='<div class="dc-home"><section class="dc-hero"><div class="dc-hero-main"><div class="dc-edition"><span class="dc-date">'+esc(displayDate(edition))+'</span><span class="dc-status">'+(done?'✓ CONCLUÍDO':started?'EM ANDAMENTO':'DISPONÍVEL')+'</span></div><h3 tabindex="-1" data-dc-focus>'+ (done?'Desafio concluído!':'Your daily challenge.')+'</h3><p>'+esc(message)+'</p><div class="dc-hero-details"><span><b>10</b> questões</span><span><b>A1–B2</b> níveis</span><span><b>1</b> edição por dia</span></div><div class="dc-hero-actions"><button class="dc-start" data-dc="'+(done?'result':'start')+'">'+btn+'</button>'+(done?'<span class="dc-hero-score">'+r.correct+'/10 · '+r.correct*10+'%</span>':'')+'</div></div><div class="dc-timer"><span class="dc-timer-label">'+(done?'NOVA EDIÇÃO EM':'TEMPO PARA CONCLUIR')+'</span><strong id="dcCountdown">--:--:--</strong><small>Renova à meia-noite<br>Horário de Belém (UTC−3)</small></div></section>'+
 summaryStats(s)+'<div class="dc-lower">'+calendar(s)+historyPanel(s)+'</div><p class="dc-local-note">'+svg('info')+' Uma tentativa oficial por dia neste navegador. Seu progresso e histórico são locais; não há ranking global.'+(!storageOK?' O armazenamento está indisponível neste dispositivo.':'')+'</p></div>';
}
function start(){
 if(!ensureCurrent())return;readStorage();let r=getRecord();if(completed(r)){setScreen('result');return}
 if(!r){records[edition]={answers:[],startedAt:new Date().toISOString()};persist()}
 feedbackIndex=null;setScreen('question');
}
function answer(selected){
 if(!ensureCurrent()||screen!=='question'||feedbackIndex!==null)return;const r=getRecord();if(!r||completed(r)||!Number.isInteger(selected)||selected< -1||selected>3)return;
 const oldLength=r.answers.length;readStorage();const latest=getRecord();
 if(!latest||latest.answers.length!==oldLength){feedbackIndex=null;setScreen(completed(latest)?'result':latest?'question':'home');toast('Progresso atualizado a partir deste navegador.');return}
 if('speechSynthesis'in window)speechSynthesis.cancel();
 feedbackIndex=latest.answers.length;latest.answers.push(selected);
 if(latest.answers.length===TOTAL){const g=resultFor(questions,latest.answers);latest.correct=g.correct;latest.completedAt=new Date().toISOString()}
 persist();renderQuestion();refreshNav();requestAnimationFrame(()=>document.querySelector('#dcNext')?.focus({preventScroll:true}));
}
function renderQuestion(){
 const r=getRecord();if(!r){setScreen('home');return}
 if(completed(r)&&feedbackIndex===null){setScreen('result');return}
 const idx=feedbackIndex!==null?feedbackIndex:r.answers.length,q=questions[idx],answered=feedbackIndex!==null,selected=answered?r.answers[idx]:-2;
 const correct=selected===q.correct,status=selected===-1?'skipped':correct?'correct':'incorrect',g=resultFor(questions,r.answers),letter=['A','B','C','D'];
 content().innerHTML='<div class="wp-session dc-session"><div class="wp-progress-head"><div><span class="wp-session-label">DAILY CHALLENGE · '+esc(edition.split('-').reverse().join('/'))+'</span><strong>Questão '+(idx+1)+' de '+TOTAL+'</strong></div><button class="wp-secondary" data-dc="pause">Pausar</button></div>'+
 '<div class="wp-progress" role="progressbar" aria-label="Progresso diário" aria-valuemin="0" aria-valuemax="'+TOTAL+'" aria-valuenow="'+r.answers.length+'"><span style="width:'+r.answers.length/TOTAL*100+'%"></span></div>'+
 '<div class="wp-score-strip"><span>Acertos <b>'+g.correct+'</b></span><span>Sequência <b>'+g.streak+'</b></span><span class="wp-spacer"></span><span class="tag">'+esc(q.word.level)+'</span><span>'+esc(q.word.category)+'</span></div>'+
 '<div class="wp-question-card"><p class="wp-question-instruction">'+esc(q.instruction)+'</p><h3 tabindex="-1" data-dc-focus>'+esc(q.prompt)+'</h3>'+(q.clue?'<p class="wp-clue">'+esc(q.clue)+'</p>':'')+
 '<div class="wp-options" role="group" aria-label="Alternativas">'+q.options.map((o,i)=>'<button class="wp-option'+(answered?(i===q.correct?' correct':i===selected?' incorrect':''):'')+'" data-dc-answer="'+i+'" '+(answered?'disabled':'')+'><span class="wp-option-letter">'+letter[i]+'</span><span>'+esc(o)+'</span>'+(answered&&i===q.correct?'<span class="wp-option-mark">✓</span>':answered&&i===selected?'<span class="wp-option-mark">×</span>':'')+'</button>').join('')+'</div>'+
 (answered?'<div class="wp-feedback '+(status==='correct'?'success':status==='skipped'?'neutral':'error')+'" role="status"><div><strong>'+(status==='correct'?'Muito bem!':status==='skipped'?'Questão pulada.':'Vamos aprender com essa!')+'</strong><p><b>'+esc(q.word.en)+'</b> · '+esc(q.word.pt)+'<br><span>'+esc(q.word.pron)+'</span></p></div><button class="wp-secondary" data-dc-audio="'+idx+'">'+svg('sound')+' Ouvir</button></div>':'')+
 '<div class="wp-question-actions">'+(answered?'<span>'+r.answers.length+' de '+TOTAL+' concluídas</span><button class="wp-primary" data-dc="next" id="dcNext">'+(idx===TOTAL-1?'Ver resultado':'Próxima questão')+'</button>':'<button class="wp-text-button" data-dc="skip">Pular questão</button><span>Escolha uma alternativa</span>')+'</div></div><p class="dc-question-note">Progresso salvo neste navegador. Você pode pausar e voltar antes da próxima edição.</p></div>';
}
function next(){if(!ensureCurrent()||feedbackIndex===null)return;feedbackIndex=null;setScreen(completed(getRecord())?'result':'question')}
function renderResult(){
 const r=getRecord();if(!completed(r)){setScreen('home');return}
 const g=resultFor(questions,r.answers),s=stats(records,edition),title=g.correct===TOTAL?'Perfect score!':g.correct>=7?'Great job!':'Keep going!';
 const share=shareText(edition,questions,r.answers,s.current);
 content().innerHTML='<div class="wp-result dc-result"><div class="wp-result-hero"><div class="wp-result-ring" style="--result:'+g.score+'%"><div><strong>'+g.score+'%</strong><small>DE ACERTO</small></div></div><div><span class="eyebrow">DAILY CHALLENGE CONCLUÍDO · '+esc(edition.split('-').reverse().join('/'))+'</span><h3 tabindex="-1" data-dc-focus>'+title+'</h3><p>'+g.correct+' de '+TOTAL+' questões corretas. Sua sequência de estudos é de '+streakText(s.current)+'.</p></div></div>'+
 '<div class="wp-result-stats"><div><strong>'+g.correct+'</strong><span>Acertos</span></div><div><strong>'+g.incorrect+'</strong><span>Erros</span></div><div><strong>'+g.skipped+'</strong><span>Puladas</span></div><div><strong>'+s.current+'</strong><span>Dias seguidos</span></div></div>'+
 '<div class="dc-pattern" aria-label="'+g.correct+' acertos, '+g.incorrect+' erros e '+g.skipped+' questões puladas">'+g.details.map(a=>'<span class="'+a.status+'" title="'+(a.status==='correct'?'Acerto':a.status==='incorrect'?'Erro':'Pulada')+'">'+(a.status==='correct'?'✓':a.status==='incorrect'?'×':'–')+'</span>').join('')+'</div>'+
 '<div class="wp-result-actions"><button class="wp-primary" data-dc="share">Compartilhar resultado</button><button class="wp-secondary" data-dc="home">Voltar ao desafio</button><button class="wp-secondary" data-view="practice">Praticar mais</button></div>'+
 (shareFallback?'<div class="dc-share-fallback"><label for="dcShareText">Copie este resultado para compartilhar:</label><textarea id="dcShareText" readonly rows="5">'+esc(share)+'</textarea></div>':'')+
 '<div class="dc-next-banner"><span>Seu próximo desafio estará disponível em</span><strong id="dcCountdown">--:--:--</strong></div>'+
 '<div class="wp-review"><h3>Revisão da edição</h3>'+g.details.map((a,i)=>{const w=a.question.word;return '<article class="wp-review-row"><span class="wp-review-status '+a.status+'">'+(a.status==='correct'?'✓':a.status==='incorrect'?'×':'–')+'</span><div><strong>'+esc(w.en)+'</strong><span>'+esc(w.pt)+' · '+esc(w.pron)+'</span>'+(a.status==='incorrect'?'<small>Sua resposta: '+esc(a.question.options[a.selected])+'</small>':a.status==='skipped'?'<small>Questão pulada</small>':'')+'</div><button class="icon-btn" data-dc-audio="'+i+'" aria-label="Ouvir '+esc(w.en)+'">'+svg('sound')+'</button></article>'}).join('')+'</div></div>';
 renderCountdownSafe();
}
function renderCountdownSafe(){updateCountdown()}
async function shareResult(){
 const r=getRecord();if(!completed(r))return;const text=shareText(edition,questions,r.answers,stats(records,edition).current);
 if(navigator.share){try{await navigator.share({title:'Wyoming Daily Challenge',text});return}catch(e){if(e?.name==='AbortError')return}}
 try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);toast('Resultado copiado! Compartilhe onde quiser.');return}}catch{}
 shareFallback=true;renderResult();const ta=document.querySelector('#dcShareText');ta?.focus();ta?.select();
}
document.addEventListener('click',e=>{
 if(view!=='daily')return;const b=e.target.closest('button');if(!b||!content().contains(b))return;
 if(b.hasAttribute('data-dc-answer')){answer(Number(b.dataset.dcAnswer));return}
 if(b.hasAttribute('data-dc-audio')){if(ensureCurrent())speak(questions[Number(b.dataset.dcAudio)].word.en,b);return}
 const action=b.dataset.dc;if(!action||!ensureCurrent())return;
 if(action==='start')start();else if(action==='result'){readStorage();setScreen('result')}else if(action==='pause'||action==='home'){if('speechSynthesis'in window)speechSynthesis.cancel();feedbackIndex=null;setScreen('home')}else if(action==='skip')answer(-1);else if(action==='next')next();else if(action==='share')shareResult();
});
document.addEventListener('keydown',e=>{if(view==='daily'&&screen==='question'&&feedbackIndex===null&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.repeat&&/^[1-4]$/.test(e.key)&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){e.preventDefault();answer(Number(e.key)-1)}});
window.addEventListener('storage',e=>{if(e.key!==STORAGE)return;readStorage();refreshNav();if(view==='daily'){feedbackIndex=null;if(completed(getRecord()))screen='result';render()}});
setInterval(()=>{if(view!=='daily')return;if(!ensureCurrent())return;updateCountdown()},1000);
root.WyomingDaily={open,refreshNav,core};
})(typeof window!=='undefined'?window:globalThis);
