'use strict';
const test=require('node:test'),A=require('node:assert/strict'),H=require('./gps-osm.js'),G=require('./gps-engine.js');
const course={type:'way',id:991,name:'Test',country:'DE',place:'Fixture',box:[0,0,.02,.02]};
const pos=([lat,lon])=>({lat,lon});
const way=(id,tags,ps)=>({type:'way',id,tags,geometry:ps.map(pos)});
const rect=(a,b,c,d)=>[[a,b],[a,d],[c,d],[c,b],[a,b]];
const root=way(991,{leisure:'golf_course',name:'Test','golf:holes':'9'},rect(.001,.001,.019,.019));
const line=way(992,{golf:'hole',ref:'1',par:'4',handicap:'3'},[[.006,.006],[.009,.006]]);
const green=way(993,{golf:'green'},rect(.0088,.0058,.0092,.0062));
const tee=way(994,{golf:'tee',ref:'1'},rect(.0059,.0058,.0062,.0062));
const fairway=way(995,{golf:'fairway'},rect(.0064,.0058,.0085,.0062));
const bunker=way(996,{golf:'bunker'},rect(.007,.0061,.0072,.0062));
const water=way(997,{golf:'water_hazard'},rect(.0065,.00605,.0074,.00615));
const convert=(...e)=>H.convert(course,{elements:[root,...e]});

test('Photon results require genuine OSM golf tags and obey country and bounded footprint',()=>{
 const ok={properties:{name:'Test',osm_key:'leisure',osm_value:'golf_course',osm_type:'W',osm_id:991,countrycode:'DE',extent:[.001,.019,.019,.001]},geometry:{coordinates:[.01,.01]}};
 const rows=H.candidates({features:[ok,ok,{...ok,properties:{...ok.properties,osm_id:999,countrycode:'ES'}}]},'DE');
 A.equal(rows.length,1);
 A.ok(H.query(rows[0]).includes('way(991)'));
 A.throws(()=>H.query({...rows[0],box:[0,0,70,130]}),/no-area/);
 A.throws(()=>H.query({...rows[0],id:'1);node(1'}),/no-area/);
 const pointOnly={...ok,properties:{...ok.properties,osm_type:'N',extent:null}};
 A.equal(H.candidates({features:[pointOnly]})[0].box,null);
 A.equal(H.countryCode('Dominikanische Republik'),'DO');
 A.equal(H.countryCode('Deutschland'),'DE');
 A.equal(H.countryCode('noSuchCountry'),null);
 A.ok(H.provider('DO').includes('/api-ca/'));
});
test('converts anchored route, real green intersection, fairway and nearby hazards',()=>{
 const m=convert(line,green,tee,fairway,bunker,water);
 A.ok(G.pack(m,'osm-way-991'));A.equal(m.source,'https://www.openstreetmap.org/way/991');
 A.equal(m.osmSummary.expected,9);A.equal(m.osmSummary.complete,1);
 A.equal(m.osmSummary.assigned.tees,1);A.equal(m.osmSummary.assigned.fairways,1);
 A.equal(m.osmSummary.assigned.bunkers,1);A.equal(m.osmSummary.assigned.waters,1);
 A.equal(m.holes[1].front[0],.0088);
 A.ok(G.meters(m.holes[1].back,[.0092,.006])<.0001);
 A.deepEqual(G.teePosition(m.holes[1]),[.006,.006]);
 A.equal(G.validateBackup({version:1,unit:'m',records:{[m.key]:{map:m,label:m.name}}}).records[m.key].map,m);
});
test('never fills missing, wrong-ref, shared or ambiguous geometry',()=>{
 let m=convert(line);
 A.equal(m.osmSummary.complete,0);A.equal(m.holes[1].middle,undefined);
 m=convert(line,{...green,tags:{golf:'green',ref:'2'}});
 A.equal(m.osmSummary.complete,0);
 m=convert(line,{...line,id:110},green);
 A.deepEqual(m.osmSummary.ambiguous,[1]);A.equal(m.osmSummary.numbered,0);
 m=convert(line,{...line,id:110,tags:{golf:'hole',ref:'2'}},green);
 A.equal(m.osmSummary.complete,0);
 m=convert();A.equal(m.osmSummary.numbered,0);A.equal(m.areas.length,1);
});
test('rejects clipped, truncated or non-course provider responses',()=>{
 A.throws(()=>H.convert(course,{elements:[root,line],remark:'timeout'}),/incomplete/);
 A.throws(()=>H.convert(course,{elements:[line]}),/no-area/);
 A.throws(()=>H.convert(course,{elements:[{...root,geometry:root.geometry.slice(1)},line]}),/no-area/);
});
test('checks relation boundaries, excludes other courses and relation holes',()=>{
 const relation={type:'relation',id:77,tags:{leisure:'golf_course'},members:[
  {type:'way',role:'outer',geometry:root.geometry.slice(0,3)},
  {type:'way',role:'outer',geometry:root.geometry.slice(2).reverse()},
  {type:'way',role:'inner',geometry:rect(.0087,.0057,.0093,.0063).map(pos)}
 ]};
 const m=H.convert({...course,type:'relation',id:77},{elements:[relation,line,green]});
 A.equal(m.areas.length,1);A.equal(m.osmSummary.numbered,0);
});

test('the saved Dominican reference recognizes La Romana without sending a fuzzy search',()=>{
 const c=H.localReference({name:'La Estancia',place:'La Romana',country:''});
 A.equal(c.id,446230829);A.equal(c.country,'DO');
 const map=require('./gps-la-estancia-do.json');
 A.equal(Object.keys(map.holes).length,0);
 A.ok(H.query({...c,box:H.referenceBounds(c,map)}).includes('way(446230829)'));
 A.equal(H.localReference({name:'La Estancia',place:'La Romana',country:'ES'}),null);
 A.equal(H.localReference({name:'La Estancia',place:'',country:''}),null);
 A.equal(H.localReference({name:'La Estancia Golf',place:'',country:'Dominikanische Republik'}).id,c.id);
 A.equal(H.localReference({name:'La Estancia',place:'Chiclana',country:''}),null);
});
