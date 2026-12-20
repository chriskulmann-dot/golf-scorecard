const test=require('node:test'),assert=require('node:assert/strict');
const W=require('./golf-world-map.js'),S=require('./golf-travel-stats.js');
const windowStub={};global.window=windowStub;require('./golf-travel-maps.js');delete global.window;const GolfTravelMaps=windowStub.GolfTravelMaps;require('./golf-world-pins.js');
const mk=(key,name,country,metadata=[],rawCountry='')=>({key,name,country,rawCountry,mapSources:new Set(metadata),managementNames:new Set([name]),entries:[],visits:[]});
test('projection matches map vertices and retains geographic orientation and small territories',()=>{
 const [x,y]=W.project(0,0);assert.deepEqual([x,y],[500,245]);
 assert(W.project(20,0)[1]<y&&W.project(0,20)[0]>x);
 const map=GolfTravelMaps.world, shapes=W.geometry(map);
 assert.equal(shapes.length,map.regions.length);
 assert.equal(shapes.filter(r=>r.path).length,map.regions.filter(r=>r.path).length);
 for(const code of ['LC','AG','GD','MQ','GP','CW','SX','AW','NZ','DE','DO']){
  const region=shapes.find(r=>r.id===code);
  assert(region&&region.xy.every(Number.isFinite),code);
 }
 assert.equal(W.isoFlag('DO'),'🇩🇴');assert.equal(W.isoFlag('unknown:sealand'),'');
});
test('markers are per central course, never per round or visit; only valid existing positions',()=>{
 const Leipzig=mk('A','GolfPark Leipzig','DE'), fake=mk('B','No GPS','DE',[{country:'DE',lat:90.1,lon:42}]);
 const explicit=mk('C','Renamed Course','LC',[{country:'LC',lat:'14.02',lng:'-60.93'}]);
 const bad=mk('D','GolfPark Leipzig','LC',[{country:'DE',lat:51,lng:12}]);
 const r={allCourses:new Map([Leipzig,fake,explicit,bad].map(c=>[c.key,c]))};
 const p=W.locations(r,GolfWorldPublicPins,S.key);
 assert.deepEqual(p.map(x=>x.course.key),['A','C']);
 assert.deepEqual(p[1].point,[14.02,-60.93]);
 assert.equal(W.explicit({lat:'',lng:null}),undefined);
 assert.equal(W.explicit({lat:0,lng:0}),undefined);
});
test('dynamic country membership does not depend on GPS; an unresolved label remains selectable',()=>{
 const noPin=mk('a','Local Links','NZ'), future=mk('b','Elsewhere','','','Unrecognized');
 const model={allCourses:new Map([['a',noPin],['b',future]]),byRegion:new Map([['NZ',[{course:noPin,evidence:true}]]])};
 assert.equal(W.groups(model,S.key).get('NZ')[0].course,noPin);
 assert.equal(W.groups(model,S.key).get('unknown:unrecognized')[0].course,future);
 model.allCourses.delete('b');model.byRegion.delete('NZ');
 assert.equal(W.groups(model,S.key).size,0);
});
test('zoom anchors a geographic point under the finger and never pans outside the canvas',()=>{
 const v={x:0,y:0,z:1},center={x:.6,y:.3};
 const q=W.move(v,4,center);assert.equal(q.x+1000*center.x/q.z,600);
 assert.equal(q.y+490*center.y/q.z,147);
 const p=W.move(q,4,{x:.5,y:.5},{x:.7,y:.7});
 assert(p.x<q.x&&p.y<q.y);
 assert.deepEqual(W.move(q,1,center),v);
});
test('an optional manual point overrides known public pins without creating duplicate markers',()=>{
 const c=mk('le','GolfPark Leipzig','DE');
 c.mapPoint=[51.412,12.41];
 const p=W.locations({allCourses:new Map([['le',c]])},GolfWorldPublicPins,S.key);
 assert.equal(p.length,1);assert.equal(p[0].precision,'manual');assert.deepEqual(p[0].point,[51.412,12.41]);
 delete c.mapPoint;
 assert.notEqual(W.locations({allCourses:new Map([['le',c]])},GolfWorldPublicPins,S.key)[0].precision,'manual');
});
test('Caribbean public course points match existing historical names and distinct same-estate layouts',()=>{
 const idx=S.regionIndex(GolfTravelMaps.world.regions);
 const names=[['Tryall Golf Club','Jamaika'],['Cinnamon Hill','Jamaika'],['White Witch','Jamaika'],['Tobago Plantations Golf & Country Club','Trinidad & Tobago']];
 const clubs=names.map(([n,c],i)=>mk(String(i),n,S.resolveCountry(c,idx)));
 const roster={allCourses:new Map(clubs.map(c=>[c.key,c]))};
 const pins=W.locations(roster,GolfWorldPublicPins,S.key);
 assert.equal(pins.length,4);
 assert.equal(new Set(pins.map(p=>p.point.join(','))).size,4);
 assert.equal(pins.filter(p=>p.course.country==='JM').length,3);
 assert.equal(pins.filter(p=>p.course.country==='TT').length,1);
 assert.equal(pins[1].source,'https://www.openstreetmap.org/way/373434536');
 assert.equal(pins[2].source,'https://www.openstreetmap.org/way/373438961');
 const variants=[mk('a','The Tryall Club','JM'),mk('b','White Witch Golf Course','JM'),mk('c','Cinnamon Hill Golf Course','JM'),mk('d','Tobago Plantations Golf Club','TT'),mk('e','White Witch','TT')];
 assert.equal(W.locations({allCourses:new Map(variants.map(c=>[c.key,c]))},GolfWorldPublicPins,S.key).length,4);
 roster.allCourses.delete('0');assert.equal(W.locations(roster,GolfWorldPublicPins,S.key).length,3);
});
test('regional projections align original geometry and GPS pins, and permit much closer bounded zoom',()=>{
 for(const kind of ['germany','europe']){
  const frame=W.mapFrame(kind),map=GolfTravelMaps[kind],shapes=W.geometry(map,frame);
  assert.equal(shapes.length,map.regions.length);
  const [west,south,east,north]=frame.bounds,[sw,sh]=frame.source;
  const p=[51.4077118,12.4106714];
  assert(frame.contains(p));
  const x=(p[1]-west)/(east-west)*sw,y=(north-p[0])/(north-south)*sh;
  const target=frame.project(...p),legacyPoint=frame.legacy(x,y);
  assert(Math.hypot(target[0]-legacyPoint[0],target[1]-legacyPoint[1])<1e-8);
  assert(shapes.every(r=>r.xy.every(Number.isFinite)&&!/NaN/.test(r.path)));
  const v=W.move({x:0,y:0,z:1},900,{x:.5,y:.5},{x:.5,y:.5},frame);
  assert.equal(v.z,frame.max);assert(v.z>25);
  assert(v.x>=0&&v.x<=frame.w-frame.w/v.z);
 }
 assert.equal(W.move({x:0,y:0,z:1},900,{x:.5,y:.5}).z,250);
});

test('Melreese remains a historical course marker on the former site; Royal Blue lies on mapped New Providence',()=>{
 const clubs=[mk('m','Melreese Golf & Country Club','US'),mk('r','Royal Blue Golf Club','BS')];
 const roster={allCourses:new Map(clubs.map(c=>[c.key,c]))};
 const pins=W.locations(roster,GolfWorldPublicPins,S.key);
 assert.equal(pins.length,2);
 assert.equal(pins[0].source,'https://www.openstreetmap.org/way/1300303135');
 assert.equal(pins[0].precision,'historical');
 assert.deepEqual(pins[0].point,[25.7922559,-80.259711]);
 assert.equal(pins[1].source,'https://www.openstreetmap.org/way/369143847');
 const shape=W.geometry(GolfTravelMaps.world).find(r=>r.id==='BS');
 const [x,y]=W.project(...pins[1].point);
 // Even-odd fill test using exactly the displayed SVG coordinate pairs.
 const rings=shape.path.split('M').filter(Boolean).map(r=>[...r.matchAll(/(-?[0-9.]+),(-?[0-9.]+)/g)].map(v=>[+v[1],+v[2]]));
 const crossings=rings.reduce((n,ring)=>n+ring.filter(([ax,ay],i)=>{
  const [bx,by]=ring[(i+1)%ring.length];
  return (ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax;
 }).length,0);
 assert.equal(crossings%2,1,'The true Royal Blue point must be inside the displayed Bahamas map');
 assert.equal(W.locations({allCourses:new Map([['x',mk('x','Melreese Golf & Country Club','DE')]])},GolfWorldPublicPins,S.key).length,0);
});

test('map choices show local courses independently of zoom, including solitary destinations',()=>{
 const names=[['Duran Golf Club','US'],['Rockledge Golf & Country Club','US'],['Melreese International','US'],['Old Quarry','CW'],['White Witch','JM']];
 const clubs=names.map(([name,c],i)=>mk(String(i),name,c));
 const pins=W.locations({allCourses:new Map(clubs.map(c=>[c.key,c]))},GolfWorldPublicPins,S.key);
 assert.equal(pins.length,names.length);
 assert.deepEqual(W.nearbyCourses(pins[0],pins).map(p=>p.course.name),['Duran Golf Club','Rockledge Golf & Country Club']);
 assert.deepEqual(W.nearbyCourses(pins[1],pins).map(p=>p.course.name),['Rockledge Golf & Country Club','Duran Golf Club']);
 assert.deepEqual(W.nearbyCourses(pins[2],pins).map(p=>p.course.name),['Melreese International']);
 assert.deepEqual(W.nearbyCourses(pins[3],pins).map(p=>p.course.name),['Old Quarry']);
});

test('North America audit locates 14 US and 4 Canadian facilities, including closed courses and spelling variants',()=>{
 const names=[
  ['US','Kebo Valley Golf Club'],['US','Signature at Westneck'],['US','Patriots Point Links'],
  ['US','Rockledge Golf & Country Club'],['US','Melreese International'],['US','Silver Lake Golf Course'],
  ['US','Granite Links Golf Club'],['US','Skyway Golf Club'],['US','Wiliam J. Devine Memorial Course'],
  ['US','Dunegrass Golf Club'],['US','Sable Oaks'],['US','Duran Golf Club'],['US','Rivertowne Country Club'],
  ['US','Virgina Beach International Golf Club'],['CA','Rockwood Park Golf Club'],['CA','The Links at Brunello'],
  ['CA','Lingan Golf Club'],['CA','Belverdere Golf Club']];
 const entries=names.map(([country,name],i)=>mk(String(i),name,country)),roster={allCourses:new Map(entries.map(c=>[c.key,c]))};
 const result=W.locations(roster,GolfWorldPublicPins,S.key);
 assert.equal(result.length,18);
 assert.equal(new Set(result.map(r=>r.point.join(','))).size,18);
 assert.equal(result.filter(r=>r.course.country==='US').length,14);
 assert.equal(result.filter(r=>r.course.country==='CA').length,4);
 assert.equal(result.find(r=>r.course.name==='Signature at Westneck').precision,'historical');
 assert.equal(result.find(r=>r.course.name==='Sable Oaks').precision,'historical-address');
 const [va1,va2]=['Signature at Westneck','Virgina Beach International Golf Club'].map(n=>result.find(r=>r.course.name===n));
 assert.notDeepEqual(va1.point,va2.point);
 const nick=result.find(r=>r.course.name==='Belverdere Golf Club');
 assert.match(nick.source,/way\/157136719$/);
 const newYork=result.find(r=>r.course.name==='Silver Lake Golf Course');
 assert.match(newYork.source,/way\/33872010$/);
 for(const p of result){
  const s=W.geometry(GolfTravelMaps.world).find(r=>r.id===p.course.country);
  const [x,y]=W.project(...p.point);
  const rings=s.path.split('M').filter(Boolean).map(r=>[...r.matchAll(/(-?[0-9.]+),(-?[0-9.]+)/g)].map(v=>[+v[1],+v[2]]));
  const n=rings.reduce((n,r)=>n+r.filter(([ax,ay],i)=>{const [bx,by]=r[(i+1)%r.length];return (ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax}).length,0);
  assert.equal(n%2,1,p.course.name+' within displayed land polygon');
 }
});
test('new facility entries outside North America are optional and country scoped',()=>{
 const entries=[mk('1','Blue Bay Beach Resort','CW'),mk('2','TPC at Karibana','CO'),mk('3','Golfclub Thülsfelder Talsperre e.V.','DE'),mk('4','Golfclub Gut Ahrendshof','DE'),mk('5','Golfclub Rhein-Main e.V.','DE'),mk('6','Guavaberry Golf & Country Club','DO'),mk('7','Rockwood Park Golf Club','US')];
 const result=W.locations({allCourses:new Map(entries.map(c=>[c.key,c]))},GolfWorldPublicPins,S.key);
 assert.deepEqual(result.map(r=>r.course.key),['1','2','3','4','5']);
 assert.equal(result[1].precision,'resort');
 assert.equal(result[3].precision,'historical');
});

test('OpenGC facility clusters retain 31,102 valid points without thousands of DOM markers',()=>{
 const raw=Array.from({length:31102},(_,i)=>({id:String(i),name:'Course '+i,country:'USA',coords:[-55+(i%112)*1.2,-179+((i*7)%358)]}));
 raw.push({coords:[0,0]},{coords:[90,189]},{coords:['48',10]});
 const xy=W.catalogLocations(raw,W.project);
 assert.equal(xy.length,31102);
 assert(xy.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));
 const world=W.clusterCatalog(xy,{x:0,y:0,z:1},1000,490,390);
 assert.equal(world.reduce((sum,b)=>sum+b.n,0),31102);
 assert(world.length<150);
 assert(world.every(b=>b.examples.length<=8));
 const [x,y]=W.project(45,-75);
 const zoom=W.clusterCatalog(xy,{x:x-2,y:y-2,z:250},1000,490,390);
 assert(zoom.reduce((sum,b)=>sum+b.n,0)<100);
 assert.deepEqual(W.clusterCatalog(xy,{x:-30,y:-30,z:250},1000,490,390),[]);
});
