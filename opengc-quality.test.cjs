const {test}=require('node:test'),a=require('node:assert/strict'),C=require('./opengc-core.js');
const nums=Array.from({length:18},(_,i)=>i+1);
const t={id:'y',name:'Yellow',units:'meters',pars:nums.map(()=>4),idx:nums,numbers:nums,lengths:nums.map(()=>300),variants:[]};
const v={audience:'men',cr:72.2,slope:125,eligible:true};
const c={id:'c1',name:'Royal Fixture',country:'Germany',city:'Wiesbaden',holes:18,credit:0,tees:[{...t,variants:[v]}]};
const db={schema:C.schema,exportedAt:'2026-12-01',license:{notice:'ODbL 1.0'},courses:[c],credits:[{label:'Sample',license:'ODbL-1.0'}]};
test('translated search aliases, country, rating and bounded pagination',()=>{
 const i=C.prepare(db,{Germany:'Deutschland'});
 a.equal(C.search(i,{query:'Wiesbaden Deutschland',country:'Germany',rated:true}).total,1);
 a.equal(C.search(i,{query:'Germany',offset:1}).rows.length,0);
 a.equal(C.search(i,{query:'Deutschland',country:'Austria'}).total,0);
});
test('processed candidate flag cannot authorize a placeholder, incomplete nine or bad category',()=>{
 for(const [cc,tt,vv] of [
  [c,t,{...v,cr:71,slope:113}],[c,{...t,idx:nums.map(()=>1)},v],
  [{...c,holes:9},t,v],[c,{...t,numbers:nums.slice(0,9)},v],
  [c,t,{...v,audience:'unknown'}],[c,{...t,name:'Course Layout'},v]
 ])a.throws(()=>C.candidate(db,cc,tt,vv));
 a.equal(C.candidate(db,c,{...t,lengths:[]},v).yards,undefined);
 a.equal(C.candidate(db,c,t,v).yards.length,18);
 a.equal(C.validPoint([0,0]),false);a.equal(C.validPoint([91,-2]),false);
});
test('batch never overwrites existing or deleted tees, and preserves license and no GPS fields',()=>{
 const own={name:'Royal Fixture Golf Club',tee:'Yellow',cr:66,slope:100}, ownBefore=JSON.stringify(own), second={...t,id:'b',name:'Blue'};
 const blocked=C.plan(db,c,[[t,v],[second,v]],[own],[]);
 a.equal(blocked.proposed.length,0);a.equal(blocked.conflicts.length,2);
 a.equal(JSON.stringify(own),ownBefore);
 const ok=C.plan(db,c,[[t,v],[second,v]],[],[]);
 a.equal(ok.proposed.length,2);
 a.ok(ok.proposed.every(p=>p.openGC.attribution.label==='Sample'&&!Object.hasOwn(p,'coords')&&!Object.hasOwn(p,'gps')));
 a.equal(C.plan(db,c,[[t,v]],[],[JSON.stringify(['Royal Fixture','Red'])]).conflicts.length,1);
 a.equal(C.plan(db,c,[[t,v],[t,v]],[],[]).conflicts.length,1);
});

test('a verified standalone nine accepts only its explicit nine-hole rating and complete stable hole sequence',()=>{
 const n=nums.slice(0,9),c9={...c,holes:9};
 const tee9={...t,numbers:n,idx:n.map(i=>2*i),pars:n.map(()=>4),lengths:n.map(()=>310)};
 const nine={...v,cr:35.6,slope:131,eligible:false};
 const row=C.candidate(db,c9,tee9,nine);
 a.equal(row.holeCount,9);
 a.equal(row.cr,35.6);
 a.equal(row.slope,131);
 a.deepEqual(row.idx,tee9.idx);
 a.equal(row.yards.length,9);
 a.throws(()=>C.candidate(db,c9,tee9,{...nine,cr:71.2}));
 a.throws(()=>C.candidate(db,c9,tee9,{...nine,cr:35,slope:113}));
 a.throws(()=>C.candidate(db,c9,{...tee9,numbers:n.map(i=>i+9)},nine));
 a.throws(()=>C.candidate({...db,credits:[{...db.credits[0],license:'proprietary'}]},c9,tee9,nine));
});

test('front and back ratings are independent; an absent or implausible value is not invented',()=>{
 const row=C.candidate(db,c,t,{...v,frontNine:{rating:34.2,slope:122},backNine:{rating:72,slope:131}});
 a.deepEqual(row.frontNine,{rating:34.2,slope:122});
 a.equal(row.backNine,null);
 a.equal(row.cr,v.cr);
 a.equal(row.pars.length,18);
});
