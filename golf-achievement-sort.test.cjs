const test=require('node:test'),assert=require('node:assert/strict'),A=require('./golf-achievement-sort.js');
test('all holes ordered newest date first, not by hole number',()=>{
 const rows=[{hole:3,date:'11.11.2026'},{hole:3,date:'24.02.2017'},{hole:5,date:'08.12.2017'},{hole:16,date:'01.02.2019'}];
 assert.deepEqual(A.ordered(rows).map(r=>r.date),['11.11.2026','01.02.2019','08.12.2017','24.02.2017']);
 assert.equal(rows[1].date,'24.02.2017');
});
test('mixed valid date formats, duplicate dates, and unknown dates',()=>{
 const rows=[{date:'2.12.2026',hole:7},{date:'2026-12-02T18:00:00Z',hole:1},{date:'09.12.2026',hole:5},{date:'31.02.2026',hole:2},{date:'',hole:8},{date:'2019',hole:1}];
 assert.deepEqual(A.ordered(rows).map(r=>r.hole),[5,1,7,1,2,8]);
 assert.equal(A.dateKey('31.02.2026'),'');
});
test('course ranking and latest course date sorting stay distinct; both have chronological details',()=>{
 const groups=[{name:'A',rows:[{date:'2017-02-24'},{date:'2019-02-01'}]},{name:'B',rows:[{date:'2026-11-11'}]}];
 assert.equal(A.groups(groups,false)[0].name,'A');
 assert.equal(A.groups(groups,true)[0].name,'B');
 assert.equal(A.groups(groups,false)[0].rows[0].date,'2019-02-01');
 assert.equal(groups[0].rows[0].date,'2017-02-24');
});
