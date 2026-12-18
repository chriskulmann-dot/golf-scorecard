const assert=require('node:assert/strict'),test=require('node:test');
const F=require('./golf-played-courses.js');
const row=(name,continent,country,state,architect,rounds,visits,last)=>({
 key:name,name,search:F.norm(name),continent:new Map([[continent,continent]]),country:new Map([[country,country]]),
 state:new Map(state?[[state,state]]:[]),architect:new Map([[architect,architect]]),
 cards:Array(rounds),visits:Array(visits),frequency:rounds+visits,last
});
const rows=[row('Ähre Links','Europe','DE','NRW','Dye',1,2,'2026-12'),row('Berg Club','Europe','DE','HH','Dye',1,0,'2026-12-10'),
 row('Ziel Golf','Asia','JP','','Aoki',0,1,'2025'),row('Namenlos','Asia','JP','','Aoki',0,0,'')];
test('combines accent-insensitive search and geography, architect, and record type',()=>{
 const state={q:'Ahre',continent:'Europe',country:'DE',state:'NRW',architect:'Dye',type:'cards'};
 assert.deepEqual(F.select(rows,state,'de').map(x=>x.name),['Ähre Links']);
 assert.deepEqual(F.select(rows,{...state,type:'visits'},'de'),[]);
 assert.deepEqual(F.select(rows,{type:'visits'},'de').map(x=>x.name),['Ziel Golf']);
});
test('sorts by label, frequency and last known date, including partial dates',()=>{
 assert.deepEqual(F.select(rows,{sort:'za'},'de').map(x=>x.name),['Ziel Golf','Namenlos','Berg Club','Ähre Links']);
 assert.equal(F.select(rows,{sort:'frequency'},'de')[0].name,'Ähre Links');
 assert.deepEqual(F.select(rows,{sort:'recent'},'de').map(x=>x.name),['Berg Club','Ähre Links','Ziel Golf','Namenlos']);
});
test('facets are derived anew from the present roster, not an inventory of labels',()=>{
 assert.deepEqual(F.choices(rows,'de').country,[['DE','DE'],['JP','JP']]);
 const fresh=[...rows.slice(0,2),row('New visit','Oceania','NZ','','New Architect',0,1,'2026')];
 assert.deepEqual(F.choices(fresh,'de').country,[['DE','DE'],['NZ','NZ']]);
 assert.deepEqual(F.choices(fresh,'de').architect,[['Dye','Dye'],['New Architect','New Architect']]);
});
test('a course opened from the map shows only that exact course, not the full archive or similar names',()=>{
 assert.deepEqual(F.scopeRows(rows,'Berg Club').map(r=>r.name),['Berg Club']);
 assert.deepEqual(F.scopeRows(rows,'missing'),[]);
 assert.equal(F.scopeRows(rows,null).length,rows.length);
});
