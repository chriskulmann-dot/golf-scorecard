'use strict';
const test=require('node:test'),A=require('node:assert/strict'),G=require('./gps-engine.js');
const origin=[18,-69],close=(x,y,err=.3)=>A.ok(Math.abs(x-y)<err,`${x} != ${y}`);
const p=(x,y)=>G.aimPoint(origin,(Math.atan2(x,y)*180/Math.PI+360)%360,Math.hypot(x,y));
const record=(point,accuracy=4)=>({point,source:'gps',accuracy,at:'2026-12-16T15:01:01.000Z'});
const shape=[p(-70,50),p(70,50),p(70,171),p(-70,71)];
test('a real outline can require substantially more carry on a rightward line',()=>{
 A.ok(G.areaReady(shape));
 const m=G.hazardRange(origin,'area',shape,0), l=G.hazardRange(origin,'area',shape,-15), r=G.hazardRange(origin,'area',shape,15);
 close(m.entry,50);close(m.carry,121);close(m.width,71);close(m.distance,50);
 A.ok(l.carry < m.carry&&m.carry<r.carry);
 A.equal(G.hazardRange(origin,'area',shape,180).carry,null);
 A.equal(G.convert(m.carry,'yd'),132);
 const after=G.hazardRange(p(0,200),'area',shape,0);A.equal(after.carry,null);
});
test('partial lines and drafts never yield carry; inside starts at zero',()=>{
 const line=G.hazardRange(origin,'line',shape.slice(0,2),0);
 close(line.distance,50);A.equal(line.carry,null);
 A.deepEqual(G.hazardRange(origin,'draft',shape,0),{distance:null,entry:null,carry:null,width:null});
 const inside=G.hazardRange(p(0,70),'area',shape,0);close(inside.distance,0);A.equal(inside.entry,0);close(inside.carry,51);
 A.equal(G.hazardRange(null,'area',shape,0).carry,null);
});
test('reject crossed perimeter, repeated vertices, and collinear closed areas',()=>{
 A.equal(G.areaReady([shape[0],shape[2],shape[1],shape[3]]),false);
 A.equal(G.areaReady([...shape,shape[0]]),false);
 A.equal(G.areaReady([p(-70,50),p(0,50),p(70,50)]),false);
});
test('concave areas add only inside width and carry ends at last exit',()=>{
 const concave=[p(-30,40),p(30,40),p(30,60),p(-10,60),p(-10,90),p(30,90),p(30,110),p(-30,110)];
 A.ok(G.areaReady(concave));
 const r=G.hazardRange(origin,'area',concave,0);
 close(r.entry,40);close(r.width,40);close(r.carry,110);
});
test('drafts and saved areas survive validated backups with observations and old records',()=>{
 const before={manual:{1:{middle:p(0,200)}}};
 const h={id:'test-a',type:'ravine',name:'Fixture only',shape:'draft',observations:[record(shape[0])]};
 const after=G.hazardUpdate(before,4,h.id,h);
 A.equal(before.hazards,undefined);
 const backup={version:1,unit:'m',records:{'guavaberry-do':after}};
 A.deepEqual(G.validateBackup(JSON.parse(JSON.stringify(backup))),backup);
 const area={...h,shape:'area',observations:shape.map(p=>record(p))};
 const checked=G.hazardUpdate(after,4,h.id,area);
 A.equal(checked.hazards[4][0].observations[0].accuracy,4);
 A.deepEqual(G.hazardUpdate(checked,4,h.id,null).manual,before.manual);
 A.throws(()=>G.hazardUpdate(before,4,h.id,{...area,observations:[record(shape[0])]}));
 A.throws(()=>G.validateBackup({...backup,records:{'guavaberry-do':{hazards:{4:[{...h,observations:[record(shape[0],99)]}]}}}}));
});
