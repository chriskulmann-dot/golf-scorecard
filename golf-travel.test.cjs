'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const W=require('./whs-engine.js');
const T=require('./golf-travel-stats.js');
const reg=(id,de,en,continent)=>({id,de,en,continent});
const regions=[
 reg('DE','Deutschland','Germany','Europe'),reg('FR','Frankreich','France','Europe'),
 reg('GP','Guadeloupe','Guadeloupe','North America'),reg('MQ','Martinique','Martinique','North America'),
 reg('LC','St. Lucia','Saint Lucia','North America'),reg('GB','Vereinigtes Königreich','United Kingdom','Europe')
];
const maps={world:{regions},europe:{regions:regions.filter(r=>r.continent==='Europe')},germany:{regions:[reg('DE-SN','Sachsen','Saxony'),reg('DE-NI','Niedersachsen','Lower Saxony'),reg('DE-NW','Nordrhein-Westfalen','North Rhine-Westphalia')]}};
const make=(name,country,date='2026-12-01',over={})=>({
 ownerId:'owner',date,hcp:20,c:{name,country,pars:Array(18).fill(4),idx:Array.from({length:18},(_,i)=>i+1),cr:71,slope:120,tee:'White'},scores:Array(18).fill(4),...over
});
function analyze(a,opts={}){return T.analyze(W.build(a,'owner').rounds,maps,W,opts);}
test('travel uses only personal rounds and deduplicates repeated import, not distinct visits',()=>{
 const a=make('GolfPark Leipzig','Deutschland');
 const b=make('GolfPark Leipzig','DE','2026-12-05');
 const unrelated=make('Guest only','France','2026-12-06',{ownerId:'guest'});
 const m=analyze([a,structuredClone(a),b,unrelated]);
 assert.equal(m.entries.length,2);
 assert.equal(m.allCourses.size,1);
 assert.equal(m.stateSet.size,1);
 const summary=T.summarize(m.byRegion.get('DE-SN'));
 assert.equal(summary.rounds,2);
 assert.equal(summary.pars,36);
 assert.equal(summary.first,'2026-12-01');
 assert.equal(summary.last,'2026-12-05');
 assert.equal(summary.bestSD,.9);
});
test('tiny and overseas areas count separately from France; UK aliases and continent are respected',()=>{
 const m=analyze([
  make('Falcons','Frankreich / Guadeloupe'), make('Empress Josephine','Martinique'),
  make('Le Golf','France'), make('Edinburgh','Schottland'),make('Castries','St. Lucia')
 ]);
 assert.deepEqual([...m.countrySet].sort(),['FR','GB','GP','LC','MQ']);
 assert.deepEqual([...m.europeSet].sort(),['FR','GB']);
 assert.deepEqual([...m.continentSet].sort(),['Europe','North America']);
});
test('unknown place supports a profile-local override, does not change archived rounds',()=>{
 const a=make('Course Abroad','unknown'),copy=structuredClone(a);
 const first=analyze([a]);
 const place=[...first.allCourses.values()][0];
 assert.equal(first.countrySet.size,0);
 assert.equal(place.country,'');
 const next=analyze([a],{overrides:{[place.editKey]:{country:'DE',state:'DE-NI'}}});
 assert.ok(next.byRegion.has('DE-NI'));
 assert.ok(next.byRegion.has('DE'));
 assert.deepEqual(a,copy);
});
test('unrated scorecards still count visits and use actual scores; no strokes invented for X',()=>{
 const a=make('Other','GB');
 Object.assign(a.c,{slope:null,architect:'Robert Trent Jones, Jr.'});
 a.scores[0]='X';a.scores[1]=3;a.scores[2]=2;a.scores[3]='';
 const m=analyze([a],{courses:[{name:'Other',country:'GB',architect:'Designer B'}]});
 const x=T.summarize(m.byRegion.get('GB'));
 assert.equal(x.rounds,1);
 assert.equal(x.bestSD,null);
 assert.equal(x.best18,null);
 assert.equal(x.pars,14);
 assert.equal(x.birdies,1);
 assert.equal(x.eagles,1);
 assert.deepEqual([...x.courses.values()][0].architects.size,2);
});
test('best 9 and 18 hole rounds are separate; back-nine uses actual back-nine pars',()=>{
 const a=make('Local','Germany');
 const b=make('Local','Germany','2026-12-04',{nineSide:'back',holeCount:9,scores:[3,...Array(8).fill(4)]});
 b.c.pars[0]=3;
 const m=analyze([a,b]);
 const x=T.summarize(m.byRegion.get('DE'));
 assert.equal(x.best9.gross,35);
 assert.equal(x.best9.relative,-1);
 assert.equal(x.best18.gross,72);
 assert.equal(x.birdies,1);
});
test('travel honours achievement exclusions using the same archive codes as the scorecard',()=>{
 const a=make('Local','Germany');
 a.scores[0]=2;a.scores[1]=3;
 a.excludedAchievements=['0:6','1:5','2:8'];
 const x=T.summarize(analyze([a]).byRegion.get('DE'));
 assert.equal(x.eagles,0);
 assert.equal(x.birdies,0);
 assert.equal(x.pars,15);
 assert.equal(x.best18.gross,69);
});
test('visits alone colour NRW with two separate layouts and no fabricated round, score or date',()=>{
 const visits=[
  {kind:'visit',club:'Golfclub Felderbach - Sprockhövel',city:'Wuppertal',country:'Deutschland',date:''},
  {kind:'visit',club:'Gut Frielinghausen',country:'Deutschland'},
  {kind:'Birdie',club:'Not a historical visit',country:'France'}
 ];
 const m=analyze([],{visits});
 const s=T.summarize(m.byRegion.get('DE-NW'));
 assert.equal(m.entries.length,0);
 assert.equal(s.courses.size,2);
 assert.equal(s.rounds,0);
 assert.equal(s.bestSD,null);
 assert.equal(s.best18,null);
 assert.equal(s.first,'');
 assert.equal(s.last,'');
 assert.deepEqual([...m.stateSet],['DE-NW']);
 assert.deepEqual([...m.countrySet],['DE']);
});
test('historical visits and archived rounds at a course count the course once and keep round statistics',()=>{
 const a=make('Golfclub Felderbach','DE','2026-12-01');
 const copy=structuredClone(a);
 const m=analyze([a],{visits:[{kind:'visit',club:'Golfclub Felderbach - Sprockhövel',country:'Deutschland',date:'2021-05-02'}]});
 const s=T.summarize(m.byRegion.get('DE-NW'));
 assert.equal(s.courses.size,1);
 assert.equal(s.rounds,1);
 assert.equal(s.pars,18);
 assert.equal(s.bestSD,.9);
 assert.equal(s.first,'2021-05-02');
 assert.equal(s.last,'2026-12-01');
 assert.deepEqual(a,copy);
});
test('historic score-only courses mark regions played but add no round, visit or score metric',()=>{
 const a=make('Golfclub Varus','Germany');
 const m=analyze([a],{
  visits:[{kind:'visit',club:'  GOLF CLUB Varus e.V. ',country:'Deutschland'}],
  evidence:[{kind:'Birdie',club:'Course Abroad',country:'France',date:'2024-03-02'},
    {kind:'Eagle',club:'Course Abroad',country:'France',date:'2024-03-02'}]
 });
 assert.equal(m.allCourses.size,2);
 const de=T.summarize(m.byRegion.get('DE')),fr=T.summarize(m.byRegion.get('FR'));
 assert.equal(de.rounds,1);assert.equal(de.visits,1);assert.equal(de.courses.size,1);
 assert.deepEqual([fr.rounds,fr.visits,fr.bestSD,fr.birdies,fr.eagles,fr.courses.size],[0,0,null,0,0,1]);
 assert.equal(fr.first,'2024-03-02');
});
test('the same club label in two known countries remains two distinct clubs',()=>{
 const m=analyze([make('Links Club','Germany'),make('Links Club','France','2026-12-03')]);
 assert.equal(m.allCourses.size,2);
 assert.equal(m.byRegion.get('DE').length,1);
 assert.equal(m.byRegion.get('FR').length,1);
});
test('existing map overrides still work under the previous course name key',()=>{
 const a=make('Golf Club Fixture','');
 const m=analyze([a],{overrides:{'["golf club fixture",""]':{country:'DE',state:'DE-NI'}}});
 assert.ok(m.byRegion.has('DE-NI'));
 assert.deepEqual([...m.allCourses.values()][0].editKeys,new Set(['["golfclub fixture",""]','["golf club fixture",""]']));
});
test('architects agree across historic comma syntax and recorded alias spelling',()=>{
 const a=make('Links','Germany');
 a.c.architect='Kirby, Ron';
 const m=analyze([a],{visits:[{kind:'visit',club:'Links',country:'Germany',architect:'Ron Kirby'}]});
 assert.deepEqual([...m.allCourses.values()][0].architects.size,1);
 assert.equal([...m.allCourses.values()][0].architects.get('ron kirby'),'Ron Kirby');
});
test('country statistics keep four UK playing regions but combine aliases of Spain',()=>{
 const visits=[
  ['Course A','England'],['Course B','Scotland'],['Course C','Wales'],['Course D','Nordirland'],
  ['Course E','Spain'],['Course F','Spanien'],['Course G','Guadeloupe'],['Course H','Martinique']
 ].map(([club,country])=>({club,country,kind:'visit'}));
 const both={...maps,world:{regions:[...regions,reg('ES','Spanien','Spain','Europe')]},
  europe:{regions:[...maps.europe.regions,reg('ES','Spanien','Spain','Europe')]}};
 const m=T.analyze([],both,W,{visits});
 const g=T.countryStatistics(m.allCourses.values(),both);
 assert.deepEqual([...g.keys()].sort(),['ES','FR','GB-ENG','GB-NIR','GB-SCT','GB-WLS']);
 assert.equal(g.get('ES').places.size,2);
 assert.equal(g.get('FR').europe,false);
 assert.equal(g.get('FR').places.size,2);
 assert.equal(m.byRegion.get('GB').length,4);
 assert.ok(m.byRegion.has('GP')&&m.byRegion.has('MQ'));
});
test('passport continents expose the same courses counted by the map without changing stored rounds',()=>{
 const played=make('Feather Links','Germany');
 const m=analyze([played],{visits:[{kind:'visit',club:'Harbour Golf',country:'Martinique'}]});
 assert.deepEqual([...m.continentSet].sort(),[...m.byContinent.keys()].sort());
 assert.equal(m.byContinent.get('Europe')[0].source,played);
 assert.equal(m.byContinent.get('North America')[0].course.name,'Harbour Golf');
 assert.equal(m.entries.length,1);
 assert.equal(m.visits.length,1);
});
test('region details show the actual contributing scorecards, tied bests and dated visits',()=>{
 const c={key:'c',name:'Fixture'};
 const first={course:c,date:'2019',evidence:true};
 const visit={course:c,date:'2025-05',visit:true};
 const a={course:c,date:'2026-01-02',n:18,gross:80,relative:8,net:40,sd:12.0,eagles:0,birdies:2,pars:4};
 const b={course:c,date:'2026-03-17',n:9,gross:40,relative:4,net:19,sd:12.0,eagles:1,birdies:0,pars:3};
 const rows=[first,visit,a,b];
 assert.deepEqual(T.metricRows(rows,'visits'),[visit]);
 assert.deepEqual(T.metricRows(rows,'rounds'),[a,b]);
 assert.deepEqual(T.metricRows(rows,'bestSD'),[a,b]);
 assert.deepEqual(T.metricRows(rows,'best9'),[b]);
 assert.deepEqual(T.metricRows(rows,'net18'),[a]);
 assert.deepEqual(T.metricRows(rows,'eagles'),[b]);
 assert.deepEqual(T.metricRows(rows,'birdies'),[a]);
 assert.deepEqual(T.metricRows(rows,'first'),[first]);
 assert.deepEqual(T.metricRows(rows,'last'),[b]);
 assert.deepEqual(T.metricRows([visit],'best9'),[]);
});
test('course flags follow the resolved territory, including flags within the UK and distinct French islands',()=>{
 assert.equal(T.courseFlag({country:'MQ'},maps),'🇲🇶');
 assert.equal(T.courseFlag({country:'GP'},maps),'🇬🇵');
 assert.equal(T.courseFlag({country:'LC'},maps),'🇱🇨');
 assert.equal(T.courseFlag({country:'GB',countryLabels:new Set(['Northern Ireland'])},maps),'🇬🇧');
 const sc=T.courseFlag({country:'GB',countryLabels:new Set(['Schottland'])},maps);
 assert.equal([...sc].length,7);
 assert.equal(sc.codePointAt(0),0x1f3f4);
 assert.equal(T.courseFlag({country:'NE-unknown'},maps),'');
});
