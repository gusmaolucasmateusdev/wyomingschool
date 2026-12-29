const test=require('node:test');
const assert=require('node:assert/strict');
const {MODES,canon,eligibleWords,buildQuiz,grade}=require('../practice.js');
const words=require('../data/vocabulary.json');
const makeRng=(seed=123456789)=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
const settings={category:'',level:'',count:20,savedOnly:false,savedIds:[],audioAvailable:true};
test('The complete dictionary is preserved',()=>{assert.equal(words.length,1000);assert.equal(new Set(words.map(w=>w.id)).size,1000)});
function verify(quiz,conf){
 const eligible=eligibleWords(words,conf);
 assert.equal(quiz.length,Math.min(conf.count,eligible.length));
 assert.equal(new Set(quiz.map(q=>q.word.id)).size,quiz.length);
 for(const q of quiz){
  assert(eligible.some(w=>w.id===q.word.id));
  assert.equal(q.options.length,4);
  assert.equal(new Set(q.options.map(canon)).size,4);
  assert(q.correct>=0&&q.correct<4);
  if(conf.mode!=='mixed')assert.equal(q.type,conf.mode);
  if(q.type==='enpt')assert.equal(q.options[q.correct],q.word.pt);
  else if(q.type==='pten'||q.type==='listening')assert.equal(q.options[q.correct],q.word.en);
  else if(q.type==='complete'){
   assert.equal(q.word.category,'Expressões');
   assert.equal(q.prompt.replace('_____',q.options[q.correct]),q.word.en);
   assert.equal(q.clue,q.word.pt);
  }else assert.fail('Unsupported question type');
 }
}
test('All five exercise modes return correct keys and four distinct choices',()=>{
 for(const mode of Object.keys(MODES)){const conf={...settings,mode};verify(buildQuiz(words,conf,makeRng()),conf)}
});
test('Every category and CEFR combination, including insufficient or empty pools',()=>{
 const categories=['',...new Set(words.map(w=>w.category))];
 for(const category of categories)for(const level of ['','A1','A2','B1','B2'])for(const mode of Object.keys(MODES)){
  const conf={...settings,mode,level,category,count:5};verify(buildQuiz(words,conf,makeRng()),conf)
 }
});
test('Saved-only and no-audio filters behave correctly',()=>{
 const conf={...settings,mode:'mixed',savedOnly:true,savedIds:[1,2,3,4,5],audioAvailable:false};
 const quiz=buildQuiz(words,conf,makeRng());verify(quiz,conf);assert(quiz.every(q=>q.type!=='listening'));
 const empty={...conf,savedIds:[]};assert.equal(buildQuiz(words,empty).length,0);
});
test('Scoring, skipped questions, and streaks',()=>{
 assert.deepEqual(grade([{status:'correct'},{status:'correct'},{status:'incorrect'},{status:'correct'},{status:'skipped'},{status:'correct'}],6),{correct:4,incorrect:1,skipped:1,streak:1,bestStreak:2,score:67});
});
