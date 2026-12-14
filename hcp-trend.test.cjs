'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const W=require('./whs-engine.js'),T=require('./hcp-trend.js');
const tee={name:'Test Club',tee:'White',pars:Array(18).fill(4),idx:Array.from({length:18},(_,i)=>i+1),cr:72,slope:113};
const iso=i=>'2026-06-'+String(i+1).padStart(2,'0');
const card=(i,sd,type)=>({ownerId:'mine',date:iso(i),c:tee,hcp:20,pcc:0,roundType:type,scores:Array.from({length:18},(_,hole)=>4+(hole<sd?1:0))});
test('Official DGV dates are sorted and never mixed with unofficial indices',()=>{
  const b=W.build([card(5,11),card(3,13)],'mine');
  b.official=[{date:iso(5),hi:21.5,source:'PDF'},{date:iso(3),hi:22,source:'DGV'},{date:null,hi:0}];
  const s=T.series(b);
  assert.deepEqual(s.official,[{date:iso(3),value:22,source:'DGV'},{date:iso(5),value:21.5,source:'PDF'}]);
  assert.equal(s.all[1].value,b.state.hi);
  assert.notEqual(s.all[1].value,s.official[1].value);
  assert.equal(s.all[1].round.r,b.rounds[1].r);
});
test('Archive history is chronological, deduplicated, and scoped to the player',()=>{
  const archive=[card(2,11,'rpr'),card(2,11,'rpr'),{...card(3,1),ownerId:'friend'},card(0,14),card(1,13,'casual')];
  const before=JSON.stringify(archive);
  const b=W.build(archive,'mine');
  const groups=W.handicapCategories(b),s=T.series(b);
  assert.deepEqual(s.sd.map(p=>p.value),[14,13,11]); // original SD even after ESR
  assert.ok(groups.all.state.window.some(x=>x.esr<0));
  for(const key of ['all','qualifying','nonqualifying'])assert.deepEqual(s[key].map(p=>[p.date,p.value]),groups[key].state.history.map(p=>[p.date,p.hi]));
  assert.equal(s.qualifying.length,1);assert.equal(s.nonqualifying.length,2);
  assert.equal(JSON.stringify(archive),before);
});
test('Rolling averages only appear after complete windows and stay chronological',()=>{
  const b=W.build(Array.from({length:12},(_,i)=>card(i,17-i)).reverse(),'mine');
  const s=T.series(b);
  assert.deepEqual(s.avg5.map(p=>p.value),[15,14,13,12,11,10,9,8]);
  assert.deepEqual(s.avg10.map(p=>p.value),[12.5,11.5,10.5]);
  assert.equal(s.avg5[0].date,iso(4));
  assert.equal(s.avg10[0].date,iso(9));
  assert.deepEqual(T.inPeriod(s.avg5,iso(10),iso(11)).map(p=>p.value),[9,8]);
});
test('Running record uses original scores and period trend never invents a comparison',()=>{
  const b=W.build([card(0,14),card(1,11),card(2,15),card(3,10)],'mine');
  const s=T.series(b);
  assert.deepEqual(s.best.map(p=>[p.value,p.round.date]),[[14,iso(0)],[11,iso(1)],[11,iso(1)],[10,iso(3)]]);
  const range=T.inPeriod(s.sd,iso(2),iso(3));
  const bestOnly=T.inPeriod(s.sd,iso(2),iso(2));
  assert.equal(T.summary(range,range).change,-5);
  assert.equal(T.summary(range,range).best.value,10);
  assert.equal(T.summary(bestOnly,bestOnly).change,null);
  assert.deepEqual(T.summary([],[]),{current:null,change:null,best:null});
});
