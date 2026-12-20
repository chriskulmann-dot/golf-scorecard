'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict'), Y=require('./golf-year.js');
const p=(key,country)=>({key,name:key,country,visits:[],history:[],architects:new Map([['a','A']])});
function fixture(){
 const a=p('A','DE'),b=p('B','ES'),c=p('C','FR'),d=p('D','PT'),e=p('E','US'),rounds=[],courseByRound=new Map();
 const add=(course,date,n,scores,ownerId='owner')=>{
  const r={ownerId,date,scores,c:{name:course.name,pars:Array(n).fill(4)}};courseByRound.set(r,course);
  rounds.push({date,n,scores,r,result:{netPoints:scores.length===n?30:undefined,sd:22.1}});
 };
 add(a,'2025-02-20',18,Array(18).fill(5));add(a,'2026-03-20',18,Array(18).fill(4));
 add(b,'2026-03-24',9,['X',1,2,3,4,5,6,null,4]);add(e,'2026-03-24',9,Array(9).fill(1),'other');
 c.visits.push({date:'2026-03',visit:true});d.visits.push({date:'',visit:true});
 d.history.push({date:'2026-03-29',evidence:true});
 return {a,b,c,d,ownerId:'owner',whs:{rounds,official:[{date:'2025-10-04',hi:25.4},{date:'2026-03-20',hi:24.9}]},
  roster:{allCourses:new Map([a,b,c,d].map(p=>[p.key,p])),courseByRound},life:[]};
}
test('arbitrary ranges and previous leap-year alignment are inclusive and never infer a date',()=>{
 assert.deepEqual(Y.previous({from:'2024-02-29',to:'2024-03-08'}),{from:'2023-02-28',to:'2023-03-08'});
 assert.deepEqual(Y.span('2024-02'),['2024-02-01','2024-02-29']);
 assert.equal(Y.span('2026-02-31'),null);
 assert.equal(Y.inPeriod(Y.span('2026-03'),{from:'2026-03-02',to:'2026-03-31'}),false);
});
test('personal dated rounds, holes, strokes, visits and distinct architect counts',()=>{
 const data=fixture(),before=JSON.stringify(data),r=Y.report(data,{from:'2026-01-01',to:'2026-12-31'});
 assert.equal(r.rounds,2);assert.equal(r.holes,26);assert.equal(r.strokes,97);assert.equal(r.numericHoles,25);
 assert.equal(r.played.size,3);assert.equal(r.visited.size,1);assert.equal(r.architects.size,1);
 assert.equal(r.gross18.value,72);assert.equal(r.gross9,null);assert.equal(r.net9,null);assert.equal(r.top.name,'A');
 assert.deepEqual([...r.geo].sort(),['DE','ES','FR','PT']);assert.equal(r.unknownDates,1);
 assert.equal(JSON.stringify(data),before);
});
test('previous course or country evidence and undated entries prevent false first-time labels',()=>{
 const data=fixture(),r=Y.report(data,{from:'2026-01-01',to:'2026-12-31'});
 assert.deepEqual([...r.newCourses.keys()],['B']);
 assert.deepEqual([...r.newCountries.keys()],['ES']);
 assert.equal(r.records.some(x=>x.key==='gross18'&&!x.first),true);
 assert.equal(r.records.some(x=>x.key==='sd'),false);
});
test('history duplicates do not add a second achievement, but distinct archived rounds still count',()=>{
 const data=fixture();
 data.life.push({ownerId:'owner',club:'B',date:'24.03.2026',hole:2,kind:'Hole-in-One'},
  {ownerId:'owner',club:'B',date:'2026-03-26',hole:2,kind:'Birdie'},
  {ownerId:'other',club:'B',date:'2026-03-25',hole:3,kind:'Birdie'});
 const r=Y.report(data,{from:'2026-01-01',to:'2026-12-31'});
 assert.equal(r.awards['Hole-in-One'],1);assert.equal(r.awards.Birdie,2);assert.equal(r.awards.Eagle,1);
 assert.equal(r.handicap.official.delta,-0.5);assert.equal(r.handicap.golfbag.points.length,0);
});
test('PDF contains valid byte offsets even with non-ASCII image bytes',async()=>{
 const blob=Y.canvasPdf('data:image/jpeg;base64,/9j/2Q==',1200,1500);
 const text=Buffer.from(await blob.arrayBuffer()).toString('latin1');
 assert.equal(blob.type,'application/pdf');
 const start=Number(text.match(/startxref\n(\d+)/)[1]);assert.equal(text.slice(start,start+4),'xref');
 for(const [i,m] of [...text.matchAll(/(\d{10}) 00000 n/g)].entries())assert.equal(text.slice(+m[1],+m[1]+7),(i+1)+' 0 obj');
});
test('detail lists match the selected period and preserve the original scorecard identity',()=>{
 const data=fixture();
 const first=data.whs.rounds[2].r;
 data.life.push({ownerId:'owner',club:'B',date:'24.03.2026',hole:2,kind:'Hole-in-One'});
 const r=Y.report(data,{from:'2026-03-22',to:'2026-03-31'});
 assert.deepEqual(r.detail.rounds.map(x=>[x.original===first,x.date,x.n,x.holes,x.numericHoles,x.strokes]),[[true,'2026-03-24',9,8,7,25]]);
 assert.equal(r.detail.firstPlayed.get('B').date,'2026-03-24');
 assert.equal(r.detail.firstCountry.get('ES').date,'2026-03-24');
 assert.equal(r.detail.visits.length,0,'month-only visit cannot be assigned to custom range');
 assert.equal(r.detail.awards.filter(x=>x.kind==='Hole-in-One').length,1,'historical duplicate omitted');
 assert.equal(r.detail.awards.find(x=>x.kind==='Hole-in-One').hole,2);
 for(const [k,n] of Object.entries(r.awards))assert.equal(r.detail.awards.filter(a=>a.kind===k).length,n);
});
