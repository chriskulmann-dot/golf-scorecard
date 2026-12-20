const test=require('node:test'),assert=require('node:assert/strict');
const p=require('./golf-personal.js');
global.GolfMissions={validateMissions:v=>Array.isArray(v)&&v.every(x=>typeof x==='string')};
test('personal commit leaves existing data, WHS and other profiles untouched',()=>{
 const old={profile:{id:'owner',hcp:25},archive:[{scores:[4]}],courses:[{name:'Club'}],golfPersonalV1:{other:{missions:['their goal']}}};
 const next=p.set(old,'owner','missions',['my goal']);
 assert.deepEqual(p.get('missions',next,'owner'),['my goal']);
 assert.equal(next.archive,old.archive);assert.equal(next.courses,old.courses);
 assert.equal(next.profile,old.profile);assert.equal(next.golfPersonalV1.other,old.golfPersonalV1.other);
 assert.equal(p.get('missions',old,'owner'),undefined);
 assert.equal(p.set(old,'other','missions',['oops']),null);
});
test('invalid module and prototype keys rejected without writing',()=>{
 assert.equal(p.validate(JSON.parse('{"__proto__":{"missions":[]}}')),false);
 assert.equal(p.validate({id:{typo:[]}}),false);
 assert.equal(p.validate({id:{missions:[5]}}),false);
 assert.equal(p.validate({id:{missions:[]}}),true);
});
test('personal suggestions support diacritics and location tokens',()=>{
 const items=[{name:'Saint-François',country:'Guadeloupe',location:'Le Golf'},{name:'François',country:'France'}];
 assert.deepEqual(p.search('francois guadeloupe',items),[items[0]]);
});
