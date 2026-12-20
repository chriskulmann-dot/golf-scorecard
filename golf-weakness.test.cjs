const {test}=require('node:test');
const assert=require('node:assert/strict');
const {collect}=require('./golf-weakness.js');
const zeros=Array(18).fill('');
const base={name:'Leipzig',country:'Deutschland',tee:'Gelb – Herren',pars:Array(18).fill(4),idx:Array.from({length:18},(_,i)=>i+1)};
const card=(stroke,options={})=>({date:'2026-01-01',c:base,ph:18,scores:[stroke,...zeros.slice(1)],...options});
test('recorded gross results, missing, X and Stableford use separate denominators',()=>{
 const rounds=[2,3,4,5,6,7,'X','',null,0,'–'].map(v=>card(v));
 const before=JSON.stringify(rounds);
 const [g]=collect(rounds),h=g.holes[0];
 assert.equal(g.roundCount,7);
 assert.deepEqual([h.count,h.scoreCount,h.parCount,h.pointsCount,h.pickedUp],[7,6,6,7,1]);
 assert.deepEqual([h.best,h.worst,h.average,h.stableford],[2,7,0.5,15/7]);
 assert.deepEqual(h.categories,{better:1,birdie:1,par:1,bogey:1,doublePlus:2});
 assert.equal(g.holes[1].average,null);
 assert.equal(JSON.stringify(rounds),before);
});
test('trend uses actual dated hole values and requires a separate full previous sample',()=>{
 const input=Array.from({length:10},(_,i)=>card(i<5?7:5,{date:'2026-01-'+String(i+1).padStart(2,'0')}));
 input.unshift(card(3,{date:'2026-02-31'}),card('X',{date:'2026-01-25'}),card('',{date:'2026-01-25'}));
 const [g]=collect(input);
 assert.deepEqual(g.holes[0].trend,[{n:5,recent:1,prior:3,change:-2},{n:10,recent:2,prior:null,change:null},{n:20,recent:null,prior:null,change:null}]);
});
test('separate tees, layouts, 18-hole and explicit back-nine cards, support centralized course identity',()=>{
 const nine={c:base,holeCount:9,nineSide:'back',ph:4,scores:[...zeros.slice(0,9),5,...zeros.slice(10)]};
 const input=[card(4),card(5,{c:{...base,name:'Leipzig Golf',tee:'Yellow – Men'}}),card(6,{c:{...base,tee:'Weiß – Herren'}}),card(7,{c:{...base,layoutName:'Süd'}}),card(8,nine)];
 const g=collect(input,{placeFor:()=>({key:'leipzig',name:'Golfpark Leipzig'})});
 assert.equal(g.length,4);
 assert.equal(g[0].roundCount,2);
 const n=g.find(g=>g.size===9);
 assert.equal(n.holes[0].number,10);
 assert.equal(n.holes[0].best,5);
 assert.equal(n.holes[0].stableford,2);
});
test('missing par or playing handicap stay unknown; validated DGV fallback only',()=>{
 assert.equal(collect([card(5,{c:{...base,pars:['–',...base.pars.slice(1)]}})])[0].holes[0].average,null);
 assert.equal(collect([card(5,{ph:'–'})])[0].holes[0].stableford,null);
 const nine={c:{...base,pars:Array(9).fill(4),idx:[1,2,3,4,5,6,7,8,9]},scores:Array(9).fill(5),ph:'–'};
 const dgvRound={holeCount:9,id:'one',playingHandicap:1,holes:nine.scores.map((strokes,i)=>({number:i+1,par:4,strokeIndex:i+1,strokes}))};
 assert.equal(collect([card(5,{...nine,dgvRound}),card(5,{...nine,dgvRound})])[0].roundCount,1);
 assert.equal(collect([card(5,{...nine,dgvRound})])[0].holes[0].stableford,2);
 assert.equal(collect([card(5,{...nine,scores:[6,...nine.scores.slice(1)],dgvRound})])[0].holes[0].stableford,null);
 assert.equal(collect([card(5,{...nine,noEstablishedHandicap:true,dgvRound})])[0].holes[0].stableford,null);
});
test('team-format scores are not used as individual scores',()=>{
 assert.deepEqual(collect([card(1,{gameFormat:'Texas Scramble'}),card(1,{playFormat:'Matchplay'})]),[]);
});
