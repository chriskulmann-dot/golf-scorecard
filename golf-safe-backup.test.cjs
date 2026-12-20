'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const B=require('./golf-safe-backup.js');
const tee=(name='Test Golf Club',extra={})=>({name,tee:'Yellow',country:'Germany',pars:[4,4,4,4,4,4,4,4,4],idx:[1,2,3,4,5,6,7,8,9],cr:36,slope:118,...extra});
const round=(c=tee(),args={})=>({c,date:'2026-12-20',ownerId:'p001',player:'Test User',scores:[4,4,4,4,4,4,4,4,4],...args});
const blank=(x={})=>({profile:{id:'p001',name:'Test User'},courses:[],archive:[],...x});
const fixture=blank({courses:[tee()],archive:[round()],opaque:{v:123},gpsBackup:{version:1,unit:'m',records:{}}});
test('encrypted format round-trips a real-shaped backup and has a fresh salt and IV',async()=>{
 const pass='A test phrase with enough length!';
 const sample=await B.seal(fixture,pass), another=await B.seal(fixture,pass);
 assert.equal(B.encrypted(sample),true);
 assert.equal(JSON.stringify(sample).includes('Test User'),false);
 assert.notEqual(sample.salt,another.salt);
 assert.notEqual(sample.iv,another.iv);
 assert.deepEqual(await B.unseal(JSON.parse(JSON.stringify(sample)),pass),fixture);
 await assert.rejects(B.unseal(sample,pass+' '));
 await assert.rejects(B.unseal({...sample,iterations:1000},pass));
 await assert.rejects(B.unseal({...sample,payload:sample.payload.slice(4)},pass));
 await assert.rejects(B.seal(fixture,'short'));
});
test('preview preserves local enrichments, exact duplicates and unknown fields',()=>{
 const existing=tee(undefined,{architect:'Personal credit'});
 const local=blank({courses:[existing],archive:[round()],extra:{local:'preserved'}});
 const p=B.plan(local,blank({courses:[tee(),tee('New Golf Club')],archive:[round()],extra:{incoming:'ignored'}}));
 const c=p.entries.filter(r=>r.kind==='courses');
 assert.deepEqual(c.map(x=>x.status),['conflict','new']);
 assert.deepEqual(B.merged(p,new Set()),local);
 const addition=B.merged(p,new Set([c[1]]));
 assert.equal(addition.courses[0].architect,'Personal credit');
 assert.equal(addition.courses[1].name,'New Golf Club');
 assert.deepEqual(addition.extra,{local:'preserved'});
 assert.equal(B.merged(p,new Set([c[0]])).courses[0].architect,undefined);
 assert.equal(local.courses.length,1);
 assert.equal(p.entries.find(x=>x.kind==='archive').status,'same');
});
test('personal items from distinct profile IDs are not adopted by merge',()=>{
 const incoming=blank({profile:{id:'p002',name:'Test User'},archive:[round(undefined,{ownerId:'p002'})],
  life:[{club:'C',kind:'visit',ownerId:'p002'}],gpsBackup:{records:{abc:{manual:{}}}},courses:[tee()]});
 const p=B.plan(blank(),incoming);
 assert.equal(p.sameProfile,false);
 assert.deepEqual(p.entries.map(x=>x.status),['new','skipped','skipped']);
 assert.deepEqual(B.merged(p,new Set(p.entries)).archive,[]);
});
test('personal objects merge by per-item identity, retaining omitted data and raw DGV records',()=>{
 const local=blank({golfPersonalV1:{p001:{clubs:[{id:'c1',model:'Local'},{id:'c2',model:'Keep'}],diary:{notes:{a:{name:'A'}},wishes:[]}}},
   dgvHistory:[{ownerId:'p001',date:'2026-11-20',club:'C',round:1,holes:18,hcp:20}]});
 const source=blank({golfPersonalV1:{p001:{clubs:[{id:'c1',model:'Other'},{id:'c3',model:'New'}],diary:{notes:{b:{name:'B'}},wishes:[]}}},
   dgvHistory:[{ownerId:'p001',date:'2026-11-20',club:'C',round:1,holes:18,hcp:22}]});
 const p=B.plan(local,source);
 const added=B.merged(p,new Set(p.entries.filter(x=>x.status==='new')));
 assert.deepEqual(added.golfPersonalV1.p001.clubs, [{id:'c1',model:'Local'},{id:'c2',model:'Keep'},{id:'c3',model:'New'}]);
 assert.deepEqual(added.golfPersonalV1.p001.diary.notes,{a:{name:'A'},b:{name:'B'}});
 assert.equal(added.dgvHistory[0].hcp,20);
 const selected=B.merged(p,new Set(p.entries));
 assert.equal(selected.golfPersonalV1.p001.clubs[0].model,'Other');
 assert.equal(selected.dgvHistory[0].hcp,22);
});
test('ambiguous rounds and duplicates are never silently multiplied',()=>{
 const local=blank({archive:[round()]});
 const incoming=blank({archive:[round(undefined,{scores:[5]}),round(undefined,{scores:[6]})]});
 const p=B.plan(local,incoming);
 assert.deepEqual(p.entries.map(x=>x.status),['ambiguous','ambiguous']);
 assert.equal(B.merged(p,new Set(p.entries)).archive.length,1);
});
test('dangerous object keys and invalid root arrays are rejected',()=>{
 assert.throws(()=>B.validateSnapshot(JSON.parse('{"courses":[],"archive":[],"geoOverrides":{"__proto__":{"changed":true}}}')));
 assert.throws(()=>B.validateSnapshot({courses:[],archive:{}}));
 assert.equal({}.changed,undefined);
 assert.equal(B.same({b:2,a:1},{a:1,b:2}),true);
});
