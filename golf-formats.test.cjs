'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const F=require('./golf-formats.js');
function make(type,holes=9,n=2){
 const e={id:'test',name:'Private',course:'Golf 1',date:'2026-12-21',league:'Club winter',...F.blank(type,holes,n)};
 for(let i=0;i<e.n;i++){e.sides[i].name='Side '+i;e.sides[i].members=e.sides[i].members.map((_,j)=>'Player '+i+'-'+j);}
 return e;
}
test('Match Play locks in 5&4 without needing unplayed holes and supports individual concessions',()=>{
 const e=make('match');
 e.sides[0].scores.splice(0,4,...Array.from({length:4},()=>[4]));
 e.sides[1].scores.splice(0,4,...Array.from({length:4},()=>[5]));
 e.holeResults[4]='a';
 a.equal(F.validate([e]),true);
 a.deepEqual(F.result(e),{match:true,diff:5,count:5,remaining:4,winner:0,state:'won',complete:true});
 e.holeResults[4]=null;
 a.equal(F.result(e).complete,false);
});
test('tied Match Play needs decision, then supports playoff or halved match',()=>{
 const e=make('match');
 for(const s of e.sides)s.scores.forEach((_,i)=>{s.scores[i]=[4];});
 a.equal(F.result(e).state,'playoff');
 e.matchEnd='b';a.equal(F.result(e).winner,1);
 e.matchEnd='tie';a.equal(F.result(e).state,'draw');
});
test('Four-ball uses lower valid result; blank and double X do not masquerade as score',()=>{
 const e=make('fourball');
 for(const s of e.sides)s.scores.forEach((_,i)=>{s.scores[i]=[4,5];});
 e.sides[0].scores[8]=['X',3];
 e.sides[1].scores[0]=[7,4];
 a.equal(F.result(e).rows[0].total,35);
 a.equal(F.result(e).rows[0].rank,1);
 for(const missing of [null,'X']){
  e.sides[1].scores[0]=[missing,'X'];
  a.equal(F.result(e).complete,false);
  a.equal(F.result(e).rows.find(r=>r.index===1).n,8);
 }
});
test('Texas Scramble requires configured tee shots and team scores; no ranking incomplete rounds',()=>{
 const e=make('texas');
 for(const [i,s] of e.sides.entries())s.scores.forEach((_,j)=>{s.scores[j]=[4+i];s.tee[j]=j%4;});
 a.equal(e.minDrives,2);
 a.equal(F.result(e).complete,true);
 e.sides[1].tee[3]=0;
 a.equal(F.result(e).rows.find(r=>r.index===1).status,'drives');
 a.equal(F.result(e).complete,false);
});
test('Scramble totals are team scores; private league groups completed type-specific results',()=>{
 const e=make('scramble');
 for(const [i,s] of e.sides.entries())s.scores.forEach((_,j)=>{s.scores[j]=[4+i];});
 const tie=JSON.parse(JSON.stringify(e));tie.id='tie';tie.sides[1].scores=tie.sides[0].scores;
 const elsewhere={...tie,league:'Different'};
 const planned=make('scramble');
 a.equal(F.result(e).rows[0].total,36);
 a.deepEqual(F.leagueTable([e,tie,elsewhere,planned],'CLUB WINTER','scramble').map(x=>[x.points,x.played]),[[4,2],[1,2]]);
 a.deepEqual(F.leagueTable([e,tie],'Club winter','texas'),[]);
});
test('rejects invalid backups without throwing',()=>{
 const e=make('tournament',18,5);
 a.equal(F.validate([e]),true);
 for(const x of [null,[{}],[e,e],[{...e,holes:15}],[{...e,sides:{length:5}}],[{...e,date:'2026-02-29'}],[{...e,type:'__proto__'}]])a.equal(F.validate(x),false);
});
