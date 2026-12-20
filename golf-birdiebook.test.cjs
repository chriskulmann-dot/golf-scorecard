'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const W=require('./whs-engine.js');
const {collect,validateEntries}=require('./golf-birdiebook.js');
const base={name:'Old Quarry',country:'Curaçao',location:'Willemstad',pars:Array(18).fill(4),tee:'Yellow'};
const shape=(...pars)=>[...pars,...Array(18-pars.length).fill(4)];
test('same identified layout combines tees without blending other named layouts',()=>{
  const west={...base,layout:'West'}, east={...base,layout:'East'}, blue={...west,tee:'Blue'};
  const rounds=[{c:west,scores:[6,6,'X'],date:'2020-11-23'},{c:blue,scores:[4,'',2],date:'2021-11-23'},{c:east,scores:[8,10,8],date:'2020-11-24'}];
  const snapshot=JSON.stringify(rounds);
  const rows=collect([west,east,blue],rounds,{whs:W});
  assert.equal(rows.length,2);
  const selected=rows.find(x=>x.label==='West');
  assert.equal(selected.metrics[0].avg,5);
  assert.equal(selected.metrics[0].bestRound,rounds[1]);
  assert.deepEqual(selected.metrics[1].recent,[rounds[0]]);
  assert.equal(selected.metrics[1].best,6);
  assert.equal(selected.metrics[2].avg,2);
  assert.equal(selected.metrics[3].avg,null);
  assert.equal(rows.find(x=>x.label==='East').metrics[0].avg,8);
  assert.equal(JSON.stringify(rounds),snapshot);
});
test('configured 9 and 18 holes and archive back-nine use correct indexes',()=>{
  const c={...base,pars:shape(4,5,4,4,4,4,4,4,4,5)};
  const short={...base,pars:Array(9).fill(3)};
  const round={c,holeCount:9,nineSide:'back',scores:[...Array(9).fill(''),7,6,5,4,3,2,2,3,4]};
  const rows=collect([c,short],[round],{whs:W});
  const selected=rows.find(x=>x.numbers[0]===10);
  assert.equal(rows.length,3);assert.equal(selected.numbers[8],18);
  assert.equal(selected.pars[0],5);assert.equal(selected.metrics[0].best,7);
});
test('central identity resolves aliases, mismatched layouts and same names in different countries',()=>{
  const rename={...base,name:'Old Quarry Golf'};
  const other={...base,country:'Germany',location:'Somewhere'};
  const amended={...base,pars:shape(3,4,4,4)};
  const rows=collect([base,other,amended],[{c:rename,scores:[7]}],{whs:W,placeKey:c=>c.country});
  assert.equal(rows.length,3);
  assert.equal(rows.find(x=>x.country===base.country&&x.pars[0]===4).metrics[0].best,7);
});
const saved={key:'course-layout',hole:1,name:base.name,numbers:[1,2,3,4,5,6,7,8,9],photos:[],notes:'My notes',strategy:'Stay left',clubs:'7-iron',hazards:'Water',landing:'Center',label:'Nine',country:'Curaçao',location:'Willemstad'};
test('backup validation preserves content and rejects duplicates, unsafe images and bounds',()=>{
  assert.deepEqual(validateEntries([saved]),[saved]);
  assert.notEqual(validateEntries([saved])[0],saved);
  for (const value of [null,{},[saved,saved],[{...saved,photos:['data:image/svg+xml;base64,abc']}],
                        [{...saved,photos:['data:image/jpeg;base64,'+'A'.repeat(73000)]}],
                        [{...saved,numbers:[3,4,5,6,7,8,9,10,11]}],[{...saved,notes:'x'.repeat(1601)}]]) {
    assert.throws(()=>validateEntries(value));
  }
});
