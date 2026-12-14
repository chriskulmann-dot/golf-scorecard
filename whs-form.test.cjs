'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const W=require('./whs-engine.js'), F=require('./whs-form.js');
const analyze=(scores,handicaps=[])=>F.analyze({rounds:scores.map((sd,i)=>({result:{sd,playHI:handicaps[i]},esr:-2}))});
test('Block averages use fixed non-overlapping latest 5/10/20 windows',()=>{
  const f=analyze(Array.from({length:40},(_,i)=>40-i));
  assert.deepEqual(f.windows,[{size:5,current:3,previous:8,delta:-5},{size:10,current:5.5,previous:15.5,delta:-10},{size:20,current:10.5,previous:30.5,delta:-20}]);
  assert.equal(f.best.result.sd,1);assert.equal(f.rolling[39],3);
  assert.deepEqual(f.rolling.slice(0,5),[null,null,null,null,38]);
});
test('One short of each comparison is not reported as a trend',()=>{
  for(const size of [5,10,20]){
    const window=count=>analyze(Array(count).fill(18)).windows.find(r=>r.size===size);
    assert.deepEqual(window(size-1),{size,current:null,previous:null,delta:null});
    assert.deepEqual(window(2*size-1),{size,current:18,previous:null,delta:null});
    assert.equal(window(2*size).delta,0);
  }
});
test('Trends include increases, are rounded symmetrically, and normalize zero',()=>{
  assert.equal(analyze([...Array(5).fill(-1),...Array(5).fill(4)]).windows[0].delta,5);
  assert.equal(analyze([...Array(5).fill(0),.1,.1,0,0,0]).windows[0].delta,0);
  assert.equal(analyze([...Array(5).fill(0),-.5,0,0,0,0]).windows[0].delta,-.1);
});
test('Playing-day share excludes unknown, includes +handicaps and treats equal as not below',()=>{
  const f=analyze([-2,-2,0,15,999],[-1,-2,0,null,undefined]);
  assert.equal(f.known,3);assert.equal(f.below,1);assert.equal(f.best.result.sd,-2);
  assert.equal(analyze([]).best,null);
});
test('Uses WHS categories, chronological order, original SDs and ignores other or invalid cards',()=>{
  const c={name:'Club',tee:'Gelb',pars:Array(18).fill(4),idx:Array.from({length:18},(_,i)=>i+1),cr:72,slope:113};
  const card=(dd,shots,roundType)=>({ownerId:'mine',date:'2026-11-'+dd,c,scores:Array(18).fill(shots),hcp:18,pcc:0,roundType});
  const rpr=card('03',4,'rpr'),casual=card('02',5,'casual'),unknown=card('01',6);
  const archive=[rpr,{...rpr},{...card('04',3),ownerId:'friend'},casual,unknown,{...card('05',3),scores:[]}];
  const snapshot=JSON.stringify(archive);
  const b=W.build(archive,'mine'),groups=W.handicapCategories(b);
  assert.deepEqual(F.analyze(groups.all).rows.map(x=>x.result.sd),[36,18,0]);
  assert.deepEqual(F.analyze(groups.qualifying).rows.map(x=>x.result.sd),[0]);
  assert.deepEqual(F.analyze(groups.nonqualifying).rows.map(x=>x.result.sd),[36,18]);
  assert.ok(b.state.window.some(r=>r.esr<0));
  assert.equal(JSON.stringify(archive),snapshot);
});
