'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const V=require('./golf-travel-visit.js'),W=require('./whs-engine.js');
test('2026, month, exact and unknown remain distinct and never manufacture a day',()=>{
 assert.deepEqual(V.parse('year','2026'),{precision:'year',value:'2026'});
 assert.deepEqual(V.parse('month','2026-02'),{precision:'month',value:'2026-02'});
 assert.deepEqual(V.parse('day','2024-02-29'),{precision:'day',value:'2024-02-29'});
 assert.equal(V.parse('day','2026-02-29'),null);
 assert.equal(V.parse('month','2026-13'),null);
 assert.equal(V.parse('year','2026-01'),null);
 assert.deepEqual(V.parse('unknown','2026'),{precision:'unknown',value:''});
 assert.equal(V.dateText(V.parse('month','2026-02'),'en-GB'),'February 2026');
 assert.equal(V.dateText(V.parse('year','2026'),'de-DE'),'2026');
 assert.equal(V.when({date:'2026-02-28'},W).precision,'day');
});
test('repeat visits remain separate; edit and delete affect one owned visit only',()=>{
 const original=[{ownerId:'p',kind:'visit',club:'One',photo:'keep',id:'old'},
   {ownerId:'q',kind:'visit',club:'One'},{ownerId:'p',kind:'Birdie',club:'One'}];
 const add={ownerId:'p',kind:'visit',club:'One',travelWhen:V.parse('year','2026')};
 const expanded=V.change(original,'p',null,add);
 assert.equal(expanded.length,4);
 assert.notEqual(expanded,original);
 assert.equal(V.change(expanded,'p',original[1],null),null);
 assert.equal(V.change(expanded,'p',original[2],null),null);
 assert.deepEqual(V.change(expanded,'p',add,{...add,club:'Two'}).slice(0,3),original);
 assert.deepEqual(V.change(expanded,'p',add,null),original);
});
