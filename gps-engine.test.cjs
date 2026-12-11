const test=require('node:test'), assert=require('node:assert/strict'), G=require('./gps-engine.js'), fs=require('node:fs');
test('zero, equatorial degree and antimeridian',()=>{
 assert.equal(G.meters([0,0],[0,0]),0);
 assert.ok(Math.abs(G.meters([0,0],[0,1])-111195)<0.1);
 assert.ok(G.meters([0,179.999],[0,-179.999])<223);
});
test('missing targets remain unknown, meters and yards round independently',()=>{
 const h={front:[0,0.001],middle:[0,0.0012]};
 assert.deepEqual(G.distances([0,0],h,'m'),{front:111,middle:133,back:null});
 assert.deepEqual(G.distances([0,0],h,'yd'),{front:122,middle:146,back:null});
 assert.equal(G.distances(null,h).front,null);
});
test('coordinates must be valid geographic pairs',()=>{
 assert.deepEqual(G.coordinate(' 18.5, -68.5 '),[18.5,-68.5]);
 for(const s of ['91,0','0,181','',',','0,2,3','1e2,0','abc,0'])assert.equal(G.coordinate(s),null);
});
test('stale and invalid locations never yield measurements',()=>{
 const fix={coords:{latitude:18,longitude:-68,accuracy:4},timestamp:50000};
 assert.deepEqual(G.capture(fix,50050),{point:[18,-68],accuracy:4,time:50000});
 assert.equal(G.capture(fix,90000),null);
 assert.equal(G.capture({...fix,coords:{...fix.coords,accuracy:-1}},50050),null);
});
test('package stays tied to Dominican course, no claim for any of its holes',()=>{
 const p=JSON.parse(fs.readFileSync('gps-la-estancia-do.json','utf8'));
 assert.ok(G.pack(p,'la-estancia-do'));assert.equal(Object.keys(p.holes).length,0);
 assert.equal(G.pack(p,'some-other-place'),false);
 assert.equal(G.key({name:'La Estancia Golf Resort',country:'Dominikanische Republik'}),'la-estancia-do');
 assert.notEqual(G.key({name:'La Estancia Golf Resort',country:'Spanien'}),'la-estancia-do');
 assert.equal(G.pack({...p,holes:{2:{middle:[45,181]}}},p.key),false);
});
test('manual points override downloaded points without mutating either',()=>{
 const record={manual:{1:{middle:[0,1]}},map:{holes:{1:{middle:[0,2],front:[0,0]}}}};
 assert.deepEqual(G.courseHole(record,1),{middle:[0,1],front:[0,0]});
 assert.deepEqual(G.courseHole({manual:record.manual},1),{middle:[0,1]});
 assert.deepEqual(G.courseHole(record,2),{});
 assert.deepEqual(record.map.holes[1].middle,[0,2]);
});

test('Leipzig package contains 18 validated greens and excludes its separate short layout',()=>{
 const p=JSON.parse(fs.readFileSync('gps-golfpark-leipzig.json','utf8'));
 assert.ok(G.pack(p,'golfpark-leipzig'));
 assert.equal(p.license,'https://opendatacommons.org/licenses/odbl/1-0/');
 assert.equal(G.key(G.leipzigCourse),'golfpark-leipzig');
 assert.notEqual(G.key({...G.leipzigCourse,pars:Array(6).fill(3)}),'golfpark-leipzig');
 assert.notEqual(G.key({...G.leipzigCourse,country:'US'}),'golfpark-leipzig');
 assert.notEqual(G.key({...G.leipzigCourse,idx:Array(18).fill(1)}),'golfpark-leipzig');
 const first={...G.leipzigCourse,pars:G.leipzigCourse.pars.slice(0,9)};
 const last={...G.leipzigCourse,pars:G.leipzigCourse.pars.slice(9).concat(Array(9).fill(null))};
 assert.equal(G.key(first),'golfpark-leipzig');
 assert.equal(G.key(last),'golfpark-leipzig');
 const all=Object.values(p.holes);
 assert.equal(all.length,18);
 all.forEach((h,i)=>{
   assert.equal(h.par,G.leipzigCourse.pars[i]);assert.equal(h.strokeIndex,G.leipzigCourse.idx[i]);
   assert.ok(h.greens.length===1&&h.tees.length>=1&&h.line.length>=2);
   assert.ok(h.front[0]>51&&h.front[0]<52);
   assert.ok(h.front[1]>12&&h.front[1]<13);
   const depth=G.meters(h.front,h.back);
   assert.ok(depth>2&&depth<110);
   assert.ok(Math.abs(G.meters(h.front,h.middle)-G.meters(h.middle,h.back))<0.04);
 });
 assert.equal(new Set(all.map(h=>h.sourceWays.green)).size,18);
 assert.ok(all.some(h=>h.waters.length>0)&&all.some(h=>h.bunkers.length>0));
});

test('new maps require an exact name, country and ordered full par signature',()=>{
 const e={key:'example',name:'Example Golf Club',country:'United Kingdom',countryAliases:['England'],aliases:['Example'],pars:[4,4,3,4,5,4,4,3,4,4,4,3,5,4,4,3,4,4]};
 assert.equal(G.catalogMatch({name:'Example',country:'England',pars:e.pars},[e]),e.key);
 assert.equal(G.catalogMatch({name:'Example',country:'Germany',pars:e.pars},[e]),null);
 assert.equal(G.catalogMatch({name:'Example',country:'England',pars:e.pars.slice(0,9)},[e]),null);
 assert.equal(G.catalogMatch({name:'Example annex',country:'England',pars:e.pars},[e]),null);
 assert.equal(G.catalogMatch(e,[e,{...e,key:'another'}]),null);
});
test('GPS backup validates portable maps and manual points without touching the source',()=>{
 const p=JSON.parse(fs.readFileSync('gps-golfpark-leipzig.json','utf8'));
 const bundle={version:1,unit:'yd',records:{[p.key]:{map:p,manual:{1:{front:[12,33]}}}}};
 assert.deepEqual(G.validateBackup(JSON.parse(JSON.stringify(bundle))),bundle);
 for(const bad of [
   {...bundle,records:{bad:{map:p}}},
   {...bundle,records:{[p.key]:{manual:{1:{front:[120,33]}}}}},
   {...bundle,records:JSON.parse('{"__proto__":{"manual":{}}}')},
 ])assert.throws(()=>G.validateBackup(bad));
});

test('all listed GPS maps have separately sourced and valid OSM green targets',()=>{
 require('./gps-catalog.js');
 const catalog=globalThis.GolfbagGPSCatalog;
 assert.ok(catalog.length);
 assert.equal(new Set(catalog.map(c=>c.key)).size,catalog.length);
 for(const c of catalog){
   const p=JSON.parse(fs.readFileSync('gps-'+c.key+'.json','utf8'));
   assert.ok(G.pack(p,c.key));
   assert.equal(G.catalogMatch(c,catalog),c.key);
   for(const [n,h] of Object.entries(p.holes)){
     assert.ok(+n<=c.pars.length);
     assert.equal(c.pars[+n-1],h.par);
     assert.equal(h.targetMethod,'osm-green-polygon-intersection');
     const depth=G.meters(h.front,h.back);
     assert.ok(depth>2&&depth<110);
     assert.ok(Math.abs(G.meters(h.front,h.middle)-G.meters(h.middle,h.back))<.07);
     assert.match(h.sourceWays.green,/^https:\/\/www\.openstreetmap\.org\/(?:way|relation)\/\d+$/);
   }
 }
});

test('simulation slider follows cumulative line lengths through a dogleg',()=>{
 const line=[[0,0],[0,.001],[.003,.001],[.003,.001]];
 const r=G.route(line);
 assert.deepEqual(G.along(r,0),line[0]);
 assert.deepEqual(G.along(r,1),line[2]);
 const middle=G.along(r,.5);
 assert.ok(G.meters(middle,[.001,.001])<0.001);
 assert.ok(Math.abs(G.progress(r,middle)-.5)<1e-8);
 assert.ok(G.meters(G.along(G.route([[0,179.99],[0,-179.99]]),.5),[0,180])<0.001);
});
test('simulation handles missing or degenerate routes without creating coordinates',()=>{
 for(const line of [null,[[0,0]],[[0,0],[0,0]],[[0,0],[90,181]]]){
  assert.equal(G.route(line),null);
  assert.equal(G.along(G.route(line),.5),null);
 }
});
test('simulation hazard distances use closest edge rather than center and zero inside',()=>{
 const square=[[0,0],[0,.001],[.001,.001],[.001,0],[0,0]];
 assert.equal(G.polygonDistance([.0005,.0005],square),0);
 assert.ok(Math.abs(G.polygonDistance([.0005,.002],square)-111.195)<.01);
 assert.equal(G.polygonDistance(null,square),null);
 assert.equal(G.polygonDistance([0,0],null),null);
});
test('simulated tee uses a stored point or a route start inside a mapped tee only',()=>{
 const h=require('./gps-golfpark-leipzig.json').holes[1];
 assert.deepEqual(G.teePosition(h),h.line[0]);
 assert.equal(G.teePosition({line:h.line}),null);
 assert.equal(G.teePosition({line:[[0,0],h.line[0]],tees:h.tees}),null);
 assert.deepEqual(G.teePosition({tee:[0,0]}),[0,0]);
});

test('shot measurement uses fresh, accurate, independently timestamped fixes',()=>{
 const now=Date.now();
 const fix=(lon,accuracy,timestamp)=>({coords:{latitude:0,longitude:lon,accuracy},timestamp});
 const first=G.shotFix(fix(0,4,now),now,now).fix;
 const second=G.shotFix(fix(.002,5,now+60000),now+60000,now+60001).fix;
 const m=G.shotDistance(first,second);
 assert.equal(G.convert(m.distance,'m'),222);
 assert.equal(G.convert(m.distance,'yd'),243);
 assert.deepEqual([m.startAccuracy,m.endAccuracy],[4,5]);
 assert.equal(G.shotFix(fix(.01,21,now),now,now).error,'coarse');
 assert.equal(G.shotFix(fix(.01,2,now-2100),now,now).error,'stale');
 assert.equal(G.shotFix(fix(.01,2,now),now,now+6000).error,'stale');
 assert.equal(G.shotDistance(first,{...second,time:first.time}),null);
 assert.equal(G.shotDistance(first,{...second,accuracy:40}),null);
 assert.equal(G.shotDistance(first,{...second,point:[180,0]}),null);
});

test('survey points keep measured and edited origins and never mix two greens',()=>{
 const empty={manual:{13:{middle:[0,1]}},map:{holes:{13:{middle:[0,2],front:[0,2],line:[[0,1],[0,2]],greens:[]}}}};
 const gps={point:[0,3],source:'gps',accuracy:4,at:'2026-12-11T15:20:00.000Z'};
 const manual={point:[0,4],source:'manual',accuracy:null,at:gps.at};
 let r=G.surveyUpdate(empty,13,'green:left:middle',gps);
 r=G.surveyUpdate(r,13,'green:right:front',manual);
 r=G.surveyUpdate(r,13,'tee:white',gps);
 r=G.surveyUpdate(r,13,'tee:red',manual);
 r=G.surveyUpdate(r,13,'bunker:1',gps);
 r=G.surveyUpdate(r,13,'water:1',manual);
 assert.equal(empty.survey,undefined);
 assert.deepEqual(G.surveyOptions(r,13),{greens:['left','right'],tees:['white','red']});
 assert.deepEqual(G.courseHole(r,13,'left','white').middle,[0,3]);
 assert.equal(G.courseHole(r,13,'left','white').front,undefined);
 assert.equal(G.courseHole(r,13,'left','white').line,undefined);
 assert.deepEqual(G.courseHole(r,13,'right','red').front,[0,4]);
 assert.equal(G.courseHole(r,13,'right','red').middle,undefined);
 assert.deepEqual(G.courseHole(r,13,'right','red').tee,[0,4]);
 assert.equal(G.courseHole(r,13,'right','red').surveySources.front,'manual');
 assert.deepEqual(G.courseHole(r,13,'').surveyHazards.map(x=>x.source),['gps','manual']);
 const clean=G.validateBackup({version:1,unit:'m',records:{'guavaberry-do':{survey:r.survey,manual:r.manual}}});
 assert.deepEqual(clean.records['guavaberry-do'].survey,r.survey);
 const removed=G.surveyUpdate(r,13,'green:left:middle',null);
 assert.equal(G.courseHole(removed,13,'left').middle,undefined);
 assert.deepEqual(G.courseHole(removed,13).middle,[0,1]);
 assert.throws(()=>G.surveyUpdate(r,13,'tee:red',{...gps,accuracy:21}),/Invalid/);
 assert.throws(()=>G.surveyUpdate(r,19,'tee:red',gps),/Invalid/);
 assert.throws(()=>G.surveyUpdate(r,13,'__proto__',gps),/Invalid/);
});
test('Guavaberry’s numbered dual green matches official par layout without inventing coordinates',()=>{
 const c={name:'Guavaberry Golf & Country Club',country:'Dominikanische Republik',pars:[4,4,5,3,4,4,3,5,4,5,4,4,3,4,3,4,5,4]};
 assert.equal(G.key(c),'guavaberry-do');
 assert.equal(G.dualGuava(c,13),true);
 assert.equal(G.dualGuava(c,12),false);
 assert.equal(G.dualGuava({...c,name:'Los Marlins'},13),false);
 assert.deepEqual(G.courseHole({},13,'right'),{});
});
