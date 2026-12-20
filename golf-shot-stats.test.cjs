const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./golf-shot-stats.js');
const nine=()=>({ownerId:'a',date:'10.12.2026',c:{name:'Test',pars:[4,3,5,4,4,4,4,4,4]},scores:[4,3,5,4,4,4,4,4,4]});
test('shots store only explicit values and preserve legitimate zero and false',()=>{
  const r=nine();
  let rows=S.withValue(r,0,'putts',0);
  assert.deepEqual(rows,{0:{putts:0}});
  assert.equal(r.shotStatsV1,undefined);
  r.shotStatsV1=rows;
  r.shotStatsV1=S.withValue(r,0,'gir',false);
  assert.deepEqual(r.shotStatsV1,{0:{gir:false,putts:0}});
  assert.deepEqual(S.withValue(r,0,'putts',undefined),{0:{gir:false}});
  assert.deepEqual(S.analyze([r]).stats.putts,{known:1,total:0});
});
test('unrecorded holes and older scorecards do not enter any denominator',()=>{
  const r=nine(),old=nine();
  r.shotStatsV1={0:{fairway:'left',gir:false,penalty:0},1:{fairway:'hit',gir:true},3:{fairway:'hit',upDown:true},4:{fairway:'right',sandSave:false}};
  const out=S.analyze([r,old]);
  assert.equal(out.rounds,1);
  assert.equal(out.holes,4);
  assert.deepEqual(out.fairways,{hit:1,left:1,right:1});
  assert.deepEqual(out.stats.fairway,{known:3,total:1});
  assert.deepEqual(out.stats.gir,{known:2,total:1});
  assert.deepEqual(out.stats.putts,{known:0,total:0});
  assert.deepEqual(out.stats.penalty,{known:1,total:0});
  assert.deepEqual(out.stats.upDown,{known:1,total:1});
  assert.deepEqual(out.stats.sandSave,{known:1,total:0});
});
test('validation rejects corrupt new fields while accepting legacy backups',()=>{
  const archive=[nine()];
  assert.ok(S.validateBackup({archive}));
  assert.ok(S.validateBackup({profile:{shotStatsEnabled:false},archive}));
  assert.equal(S.validateBackup({profile:{shotStatsEnabled:'false'},archive}),false);
  assert.equal(S.validateBackup({archive:[{...nine(),shotStatsV1:{0:{gir:0}}}]}),false);
  assert.equal(S.validateBackup({archive:[{...nine(),guests:[{shotStatsV1:{18:{putts:2}}}]}]}),false);
  assert.equal(S.validateBackup({round:{shotStatsV1:JSON.parse('{"__proto__":{"putts":3}}')}}),false);
  assert.throws(()=>S.withValue(nine(),0,'putts',-1));
  assert.throws(()=>S.withValue(nine(),18,'putts',1));
});
test('date and managed course filters compose without assuming missing dates',()=>{
  const a=nine(),b={...nine(),date:'2026-12-11',c:{name:'Alias'}},c={...nine(),date:'31.02.2026',c:{name:'Alias'}};
  const placeFor=()=>({key:'managed:1',name:'Current name'});
  assert.deepEqual(S.filterRounds([a,b,c],{placeFor,course:'managed:1',from:'2026-12-10',to:'2026-12-10'}),[a]);
  assert.deepEqual(S.filterRounds([a,b,c],{placeFor,course:'managed:1'}),[a,b,c]);
});
test('unknown tee par does not fabricate a fairway opportunity',()=>{
  const r=nine();r.c.pars=Array(18).fill(4);r.shotStatsV1={0:{fairway:'hit',gir:true}};
  assert.deepEqual(S.analyze([r]).stats.fairway,{known:0,total:0});
});
