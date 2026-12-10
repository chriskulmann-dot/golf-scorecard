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
