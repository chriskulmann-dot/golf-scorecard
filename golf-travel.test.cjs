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
