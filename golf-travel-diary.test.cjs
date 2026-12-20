const {test}=require('node:test'),a=require('node:assert/strict'),D=require('./golf-travel-diary');
const manual={date:'2019-01',source:{travelVisitId:'one',club:'Club',date:'2019-01'},visit:true};
const manual2={date:'2020',source:{club:'Club',date:'2020'},visit:true};
const round={date:'2021-01-02',n:9,source:{roundId:'round-a',c:{name:'Club',pars:[4,3,4]},scores:[4,3,4]}};
const roster={allCourses:new Map([['a',{key:'a',name:'Club',country:'DE',rawCountry:'Germany',visits:[manual,manual2],entries:[round]}]])};
const wish={id:'a',name:'Club',country:'Germany',location:'Berlin',courseKey:'',point:[52,13],pointSource:'manual'};
const note={name:'Club',date:'2020',memory:'With friends',ratings:{overall:3,greens:4},fee:{amount:50,currency:'EUR'},hole:7,photos:[]};
test('separates existing rounds, historical visits and wishes without mutating original data',()=>{
 const snapshot=JSON.stringify([...roster.allCourses]);const rows=D.visits(roster);
 a.equal(rows.length,3);a.equal(rows[0].visit,false);a.equal(rows[1].visit,true);
 a.equal(new Set(rows.map(r=>r.id)).size,3);
 a.deepEqual(D.mapWishes({wishes:[wish,{...wish,id:'b',name:'Nearby'}]},roster).map(w=>w.id),['b']);
 a.equal(JSON.stringify([...roster.allCourses]),snapshot);
});
test('does not force legacy visits with missing IDs into same annotation key',()=>{
 const r={allCourses:new Map([['r',{key:'r',name:'Course',visits:[manual2,structuredClone(manual2)],entries:[]}]])};
 a.equal(new Set(D.visits(r).map(v=>v.id)).size,2);
});
test('strict diary validation leaves unrecorded values missing and bounds photo storage',()=>{
 a.equal(D.validate(D.empty()),true);
 a.equal(D.validate({notes:{r:note},wishes:[wish]}),true);
 for(const n of [{...note,ratings:{bogus:1}},{...note,photos:['data:image/svg+xml;base64,AAA=']},{...note,fee:{amount:-4,currency:'EUR'}},{...note,hole:19}]){
  a.equal(D.validate({notes:{r:n},wishes:[]}),false);
 }
 for(const w of [{...wish,point:[95,13]},{...wish,point:['',13]},{...wish,point:[0,0]},{...wish,pointSource:'guessed'}]){
  a.equal(D.validate({notes:{},wishes:[w]}),false);
 }
 a.equal(D.validate({notes:{},wishes:[wish,{...wish,id:'other',name:'cLUB'}]}),false);
 const large={...note,photos:Array(3).fill('data:image/jpeg;base64,'+'A'.repeat(150002))};
 a.equal(D.validate({notes:{a:large,b:large,c:large},wishes:[]}),false);
});
test('course points are explicit only and ranking uses recorded overall ratings only',()=>{
 const rows=D.visits(roster);a.equal(D.coursePoint({lat:'',lng:13}),null);a.deepEqual(D.coursePoint({latitude:52,longitude:13}),[52,13]);
 a.deepEqual(D.rankings(rows,{[rows[0].id]:note,[rows[1].id]:{...note,ratings:{}},[rows[2].id]:{...note,ratings:{overall:5}}}),[{name:'Club',count:2,rating:4}]);
});
