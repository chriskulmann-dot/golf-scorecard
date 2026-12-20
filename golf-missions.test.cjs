'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const M=require('./golf-missions.js');
const based={id:'a',title:'Mein erstes Ziel',created:'2026-12-20'};
const score=(v,date='2022-01-01',n=18)=>({n,scores:Array(n).fill(v),date,result:{sd:17.1}});
const w={rounds:[score(5),score(4,'2021-06-10',9),{...score(4),scores:Array(18).fill('X')},{...score(5),date:'2022-01-02',result:{sd:19}}]};
test('validates fresh and backup definitions without allowing duplicate ids',()=>{
 const m={...based,kind:'gross',target:100};
 assert.equal(M.validateMissions([m]),true);
 assert.equal(M.validateMissions([]),true);
 assert.equal(M.validateMissions([m,{...m}]),false);
 assert.equal(M.validateMissions([{...m,created:'2026-02-31'}]),false);
 assert.equal(M.validateMissions([{...m,manual:1}]),false);
 assert.equal(M.validateMissions([{...m,target:'100'}]),false);
 assert.equal(M.validateMissions([{...m,target:99.9}]),false);
 assert.equal(M.validateMissions([{...m,kind:'unknown'}]),false);
});
test('gross threshold uses complete 18 only, strict under and first historical day',()=>{
 assert.equal(M.bestGross(w),90);
 assert.deepEqual(M.progress({...based,kind:'gross',target:100},{whs:w}),{value:1,goal:1,best:90,completed:true,completedDate:'2022-01-01'});
 assert.equal(M.progress({...based,kind:'gross',target:90},{whs:w}).completed,false);
});
test('best improvement is measured against baseline without accepting nine holes or prior day',()=>{
 assert.equal(M.progress({kind:'improve',baseline:100,asOf:'2022-01-03'},{whs:w}).completed,false);
 assert.equal(M.progress({kind:'improve',baseline:100,asOf:'2022-01-02'},{whs:w}).completedDate,'2022-01-02');
});
test('dedicated index sources, plus-handicaps, and original differentials',()=>{
 const whs={...w,official:[{hi:9.9,date:'2025-01-01'}],state:{history:[{hi:-1,date:'2026-10-10'}]}};
 assert.equal(M.progress({kind:'official',target:9.9},{whs}).completedDate,'2025-01-01');
 assert.equal(M.progress({kind:'handicap',target:9.9},{whs}).completedDate,'2026-10-10');
 assert.equal(M.progress({kind:'differential',target:17.1},{whs}).completedDate,'2021-06-10');
 assert.equal(M.progress({kind:'official',target:9.9},{whs:w}).best,null);
});
test('roster counts distinct entities including historical visits and authors, not catalog-only courses',()=>{
 const p=(key,country,architect,visits)=>({key,country,architects:new Map([[architect,architect]]),visits});
 const roster={allCourses:new Map([
  ['a',p('a','DE','Ebert',[{date:'2019-02-06'},{date:'2020-10-02'}])],
  ['b',p('b','DE','Ebert',[{date:'2024'}])],
  ['c',p('c','ES','Doak',[{}])],
  ['d',p('d','US','Other',[])]
 ])};
 assert.deepEqual(M.progress({kind:'courses',target:2},{roster}),{value:3,goal:2,completed:true,completedDate:''});
 assert.equal(M.progress({kind:'countries',target:1},{roster}).completedDate,'2019-02-06');
 assert.equal(M.progress({kind:'countries',target:2},{roster}).value,2);
 assert.equal(M.progress({kind:'architects',target:3},{roster}).completed,false);
});
test('layout-specific par, birdie and eclectic evidence are separate and never fill blank holes',()=>{
 const g={key:'az',name:'Golfpark Äß',size:9,holes:[10,11,12,13,14,15,16,17,18],pars:Array(9).fill(4),caption:'9 Loch · B',origins:new Set([
  {date:'2021-07-03',scores:Array(18).fill(3).map((s,i)=>i===17?'X':i===16?4:s)},
  {date:'2021-07-05',scores:Array(9).fill(3),excludedAchievements:['0:5']}
 ])};
 const state={dreams:[g]};
 assert.equal(M.progress({kind:'birdies',layout:'az'},state).completedDate,'2021-07-05');
 assert.equal(M.progress({kind:'pars',layout:'az'},state).value,1);
 assert.equal(M.progress({kind:'dream',layout:'az'},state).completedDate,'2021-07-05');
 assert.equal(M.progress({kind:'dream',layout:'different'},state).value,null);
 assert.equal(M.searchLayouts([g],'ass b').length,1);
 assert.equal(M.searchLayouts([{...g,unclear:true}],'ass b').length,0);
});
test('manual mission stores real completion date only if at target',()=>{
 const m={...based,kind:'custom',target:5,manual:5,completed:'2026-12-20'};
 assert.equal(M.validateMissions([m]),true);
 assert.equal(M.validateMissions([{...m,manual:4}]),false);
 assert.equal(M.progress(m,{}).completedDate,'2026-12-20');
});
