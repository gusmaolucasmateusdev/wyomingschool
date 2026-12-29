const test=require('node:test');
const assert=require('node:assert/strict');
const d=require('../daily.js');
const {canon}=require('../practice.js');
const words=require('../data/vocabulary.json');
test('Midnight in Belém, including month/year transitions',()=>{
 assert.equal(d.dateKey(new Date('2026-12-29T02:59:59Z')),'2026-12-28');
 assert.equal(d.dateKey(new Date('2026-12-29T03:00:00Z')),'2026-12-29');
 assert.equal(d.nextReset('2026-12-31'),Date.parse('2027-01-01T03:00:00Z'));
 assert.equal(d.countdown(86400000),'24:00:00');
 assert.equal(d.countdown(59901),'00:01:00');
 assert.equal(d.countdown(-1),'00:00:00');
 assert.equal(d.shiftDate('2028-03-01',-1),'2028-02-29');
 assert.equal(d.validDate('2026-02-30'),false);
});
test('Daily edition stays identical across data order and new words; dates change',()=>{
 const key='2026-12-28',q=d.makeDaily(words,key);
 assert.deepEqual(q,d.makeDaily([...words].reverse(),key));
 assert.deepEqual(q,d.makeDaily([...words,{...words[0],id:1001}],key));
 assert.notDeepEqual(q,d.makeDaily(words,d.shiftDate(key,1)));
 for(let i=0;i<30;i++){
  const quiz=d.makeDaily(words,d.shiftDate(key,i));
  assert.equal(quiz.length,10);
  assert.equal(new Set(quiz.map(q=>q.word.id)).size,10);
  for(const q of quiz){
   assert.equal(q.options.length,4);assert.equal(new Set(q.options.map(canon)).size,4);
   assert.notEqual(q.type,'listening');
   if(q.type==='enpt')assert.equal(q.options[q.correct],q.word.pt);
   else if(q.type==='pten')assert.equal(q.options[q.correct],q.word.en);
   else assert.equal(q.prompt.replace('_____',q.options[q.correct]),q.word.en);
  }
 }
});
test('Invalid stored records are removed; valid progress is preserved',()=>{
 const full={answers:Array(10).fill(0),correct:4,completedAt:'test'};
 const clean=d.cleanRecords({'2026-12-28':full,'2026-12-29':{answers:[-1,2]},'2026-02-30':full,'2026-12-27':{answers:[4]},'2026-12-26':{answers:Array(10).fill(0)}});
 assert.deepEqual(Object.keys(clean),['2026-12-28','2026-12-29']);
 assert.equal(d.completed(clean['2026-12-28']),true);
 assert.equal(d.completed(clean['2026-12-29']),false);
});
test('Streak includes today or yesterday, ignores partial and future days',()=>{
 const full={answers:Array(10).fill(0),correct:7};const records={};
 for(const day of [24,25,27,28,31])records['2026-12-'+day]=full;
 records['2026-12-29']={answers:[0]};
 const s=d.stats(records,'2026-12-29');
 assert.equal(s.current,2);assert.equal(s.longest,2);assert.equal(s.total,4);assert.equal(s.best,7);
 assert.equal(d.stats(records,'2026-12-30').current,0);
});
test('Result and sharing include skips, score, streak and no answer spoilers',()=>{
 const q=d.makeDaily(words,'2026-12-28');const a=q.map((x,i)=>i<7?x.correct:i<9?(x.correct+1)%4:-1);
 const r=d.resultFor(q,a);assert.equal(r.correct,7);assert.equal(r.incorrect,2);assert.equal(r.skipped,1);assert.equal(r.score,70);
 const s=d.shareText('2026-12-28',q,a,2);
 assert.match(s,/28\/12\/2026 · 7\/10 \(70%\)/);assert.match(s,/🟩🟩🟩🟩🟩🟩🟩🟥🟥⬜/);assert.match(s,/Sequência: 2 dias/);
});
