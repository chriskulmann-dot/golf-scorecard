const test=require('node:test'),assert=require('node:assert/strict');
const E=require('./golf-data-export.js'),T=require('./golf-tabular.js');
global.GolfbagWHS=require('./whs-engine.js');
function fixture(){
 const c={name:'Secret Course',country:'Secret Country',tee:'Gelb',cr:72.3,slope:121,pars:Array(18).fill(4),idx:Array.from({length:18},(_,i)=>i+1)};
 const r={ownerId:'secret-id',player:'Private Name',c,date:'19.12.2026',scores:[4,3,...Array(16).fill(5)],hcp:20,ph:21,shotStatsV1:{0:{gir:false,putts:0}}};
 const ownNine={...r,roundType:'rpr',holeCount:9,nineSide:'back',scores:Array(9).fill(5)};
 const enemy={...r,ownerId:'second-id',player:'OTHER COMPANION'};
 return {profile:{id:'secret-id',name:'Private Name',avatar:'data:image/png;base64,AAA',hcpHistory:[{date:'2026-12-10',hcp:20}]},
   archive:[{...r,guests:[enemy]}, {...enemy,guests:[ownNine]}],courses:[c],
   life:[{ownerId:'secret-id',kind:'visit',club:c.name,country:c.country,note:'private text',photo:'data:image/png;base64,AAA'}],
   gpsBackup:{records:{q:{survey:{}}}},heroPhoto:'image metadata',notes:{hidden:'private text'}};
}
test('extracts own rows only, correct back nine numbering and explicit zero/false',()=>{
 const d=fixture(),before=JSON.stringify(d);
 const groups=E.gather(d);
 assert.equal(groups.scorecards[0].rows.length,27);
 assert.equal(groups.scorecards[0].rows[18][6],10);
 assert.equal(groups.scorecards[0].rows[26][6],18);
 assert.deepEqual(groups.shotStats[0].rows[0].slice(5,8),[null,false,0]);
 assert.equal(groups.visits[0].rows.length,1);
 assert.equal(JSON.stringify(d),before);
 assert.doesNotMatch(JSON.stringify(groups),/OTHER COMPANION|Private Name|secret-id|private text|base64/);
});
test('anonymized file contains only named aggregate counters and no underlying personal values',()=>{
 const x=E.anonymous(fixture());
 assert.deepEqual(x,{
   format:'golfbag-anonymized-summary-v1',my_rounds:2,visits_without_scorecard:1,
   gross_18_hole_bands:{under_80:0,from_80_to_89:1,from_90_to_99:0,from_100_to_109:0,at_least_110:0}
 });
 assert.doesNotMatch(JSON.stringify(x),/Private|Secret|COMPANION|2026|image|country|Gelb|survey|secret-id/);
});
test('partial archive writes only selected categories and never includes implicit surveys or guest rounds',()=>{
 const d=fixture(),tables=E.gather(d);
 const subset=E.selective(d,['scorecards','handicap'],d.gpsBackup,tables);
 assert.deepEqual(Object.keys(subset.data),['scorecards','handicap']);
 assert.equal(subset.data.scorecards.length,2);
 assert.ok(subset.data.scorecards.every(x=>!Object.hasOwn(x,'shotStatsV1')&&!Object.hasOwn(x,'guests')));
 assert.doesNotMatch(JSON.stringify(subset),/OTHER COMPANION|image|survey/);
});
test('GPS projection excludes public OSM map geometry and includes manually observed timestamps only',()=>{
 const p={point:[51.33,12.3],source:'gps',at:'2026-12-20T01:00:00Z',accuracy:3};
 const gps={unit:'m',records:{place:{map:{holes:[1]},survey:{1:{'green:main:middle':p}}}}};
 const rows=E.gather(fixture(),{gps}).survey[0].rows;
 assert.deepEqual(rows,[['place',1,'green:main:middle',null,null,51.33,12.3,'gps',3,'2026-12-20T01:00:00Z']]);
 assert.deepEqual(Object.keys(E.gpsRecords(gps).place),['survey']);
});
test('CSV escapes free text and spreadsheet formula introducers without converting negative numbers',()=>{
 const t={headers:['site','sd','other'],rows:[['  =SUM(2;3)',-5.1,'A";\nB'],['＠SUM(2)',0,null],[false,null,'x']]};
 assert.equal(T.csv(t), '\ufeff"site";"sd";"other"\r\n"\'  =SUM(2;3)";-5,1;"A"";\nB"\r\n"\'＠SUM(2)";0;\r\n"false";;"x"\r\n');
 assert.match(T.csv(t,{locale:'en'}),/,-5\.1,/);
});
test('XLSX stores formulas as text, valid numeric and boolean types, and archive signature',()=>{
 const result=T.xlsx([{title:'Courses',headers:['Test','HCP','Boolean','Blank'],rows:[['=1+2',-1.2,false,null]]}]);
 const raw=Buffer.from(result);
 assert.equal(raw.readUInt32LE(0),0x04034b50);
 assert.equal(raw.readUInt32LE(raw.length-22),0x06054b50);
 assert.match(raw.toString(),/<c r="A2" t="inlineStr"><is><t xml:space="preserve">=1\+2<\/t>/);
 assert.match(raw.toString(),/<c r="B2"><v>-1\.2<\/v><\/c>/);
 assert.match(raw.toString(),/<c r="C2" t="b"><v>0<\/v><\/c>/);
 assert.doesNotMatch(raw.toString(),/<f>|r="D2"/);
});
