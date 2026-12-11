'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),W=require('./whs-engine.js');
const tee=(n=18,over={})=>({name:'Test Club',tee:'Gelb',pars:Array(n).fill(4),idx:Array.from({length:n},(_,i)=>i+1),cr:n===18?72:36,slope:113,...over});
const date=i=>new Date(Date.UTC(2026,0,1)+i*86400000).toISOString().slice(0,10);
const entry=(sd,i,playHI=null)=>({sd,raw:sd,date:date(i),key:String(i),playHI});
const series=scores=>scores.reduce((s,x,i)=>W.append(s,entry(x,i)),W.empty());
const archived=(counts,i,c=tee(),over={})=>({ownerId:'own',c,scores:counts,date:date(i),hcp:18,...over});
test('DGV table covers every count and WHS rounds negative ties towards zero',()=>{
  assert.deepEqual(Array.from({length:20},(_,i)=>W.olderTable(i+1)[0]),[1,1,1,1,1,2,2,2,3,3,3,4,4,4,5,5,6,6,7,8]);
  assert.deepEqual(Array.from({length:6},(_,i)=>W.olderTable(i+1)[1]),[-2,-2,-2,-1,0,-1]);
  assert.equal(series([18.2]).hi,16.2);
  assert.equal(series([10,12,14,16,18,20]).hi,10);
  assert.equal(W.round(-1.55),-1.5);assert.equal(W.index('+2,3'),-2.3);
});
test('18 holes: actual vs adjusted, X and known or unknown PCC',()=>{
  const gross=[13,'X',...Array(16).fill(4)];
  let r=W.validate(archived(gross,1));
  assert.equal(r.gross,null);assert.equal(r.ch,18);assert.equal(r.gbe,78);assert.equal(r.sd,6);assert.equal(r.pccAssumed,true);
  r=W.validate(archived(gross,1,tee(),{pcc:2}));assert.equal(r.sd,4);assert.equal(r.pccAssumed,false);
  assert.equal(W.validate(archived(Array(18).fill(4),1,tee(),{hcp:-2})).ch,-2);
  assert.equal(W.strokes(-2,18,18),-1);assert.equal(W.strokes(-2,16,18),0);
  assert.equal(W.ceilings(W.rating(tee()),56)[0],9);
});
test('9 holes: DGV expected score, PCC half, and published SI order',()=>{
  const c=tee(9,{cr:36.4,slope:116,idx:[18,2,4,6,8,10,12,14,16]});
  const r=W.validate(archived(Array(9).fill(5),1,c,{holeCount:9,hcp:17.5,pcc:2}));
  assert.equal(r.ch,9);assert.equal(r.tee.si[0],9);assert.equal(r.gbe,45);assert.equal(r.sd,17.7);
  assert.equal(W.expectedNine(20),11.6);
  assert.equal(W.courseHandicap(2.9,W.rating(tee(9),9)),2);
  assert.equal(W.validate(archived(Array(18).fill(5),1,tee(),{holeCount:9})).reason,'rating');
});
test('ESR triggers on unrounded differential and adjusts earlier records cumulatively',()=>{
  let s=series([20,20]);
  s=W.append(s,{...entry(13,2,20),raw:13.01});
  assert.deepEqual(s.window.map(x=>x.esr),[0,0,0]);
  s=W.append(s,entry(13,3,20));assert.deepEqual(s.window.map(x=>x.esr),[-1,-1,-1,-1]);
  s=W.append(s,entry(10,4,20));assert.deepEqual(s.window.map(x=>x.esr),[-3,-3,-3,-3,-2]);
});
test('20/21: count ties and show which old record drops',()=>{
  let s=series(Array(20).fill(12));assert.deepEqual(s.used,['19','18','17','16','15','14','13','12']);
  let n=W.append(s,entry(12,20));assert.equal(n.dropped.key,'0');assert.equal(s.used.includes('0'),false);
  s=series([1,...Array(19).fill(12)]);n=W.append(s,entry(12,20));
  assert.equal(n.dropped.key,'0');assert.equal(s.used.includes('0'),true);assert.equal(n.window.length,20);assert.equal(n.count,21);
});
test('soft cap and hard cap limits, including rolling low and plus index',()=>{
  assert.deepEqual(W.capIndex(17,12),{hi:16,cap:'soft'});
  assert.deepEqual(W.capIndex(24,12),{hi:17,cap:'hard'});
  assert.equal(W.capIndex(1,-3).hi,0.5);
  assert.equal(series(Array(20).fill(-2.3)).hi,-2.3);
  let s=series(Array(20).fill(10));assert.equal(s.low,8);
  for(let i=20;i<41;i++)s=W.append(s,entry(34,i));
  assert.equal(s.hi,13);assert.equal(s.cap,'hard');
});
test('archived DGV duplicates, equivalent alternate imports, valid ownership and missing ratings',()=>{
  const s=Array(18).fill(4);
  const holes=s.map((strokes,i)=>({number:i+1,strokes,par:4,strokeIndex:i+1}));
  const d={id:'dgv-1',holeCount:18,courseRating:72,slope:113,handicapIndex:18,courseHandicap:18,holes};
  const a=archived(s,1,tee(),{dgvRound:d}),b=archived(s,1,tee(18,{tee:'Yellow – Garmin'}),{garminId:'g'});
  const bad=archived(s,2,tee(18,{slope:null}));
  const otherSource=archived(s,1,tee(),{dgvRound:{...d,id:'dgv-2'}});
  const obj=W.build([a,b,a,otherSource,bad,{...a,ownerId:'guest'},archived(s,3,tee(),{ownerId:'friend'})],'own');
  assert.equal(obj.state.count,2);assert.equal(obj.duplicates.length,2);assert.equal(obj.rejected[0].result.reason,'rating');
  assert.equal(W.validate({...a,scores:s.map((x,i)=>i===0?'':x)}).reason,'scores');
});
test('simulation is a rebuild of the next window, no mutation, bound is exact',()=>{
  const s=series([3,...Array(19).fill(15)]),t=W.rating(tee());
  const old=JSON.stringify(s);
  const result=W.simulate(s,t,84,s.hi,date(21));
  const bound=W.threshold(s,t,s.hi,date(21),x=>x<s.hi);
  assert.equal(result.dropped.key,'0');assert.equal(JSON.stringify(s),old);
  assert.ok(W.simulate(s,t,bound,s.hi,date(21)).hi<s.hi);
  const next=W.simulate(s,t,bound+1,s.hi,date(21));assert.ok(!next||next.hi>=s.hi);
  assert.equal(W.simulate(s,t,200,s.hi,date(21)),null);
});
test('practice card: live partial points, no projection until complete, picked-up maps to zero',()=>{
 const t=W.rating(tee());const r=W.planCard(t,18,[4,5,9,'X']);
 assert.equal(r.filled,4);assert.equal(r.pts,5);assert.equal(r.adjusted,null);
 assert.deepEqual(r.rows.slice(0,5).map(x=>x.pts),[3,2,0,0,null]);
 const full=W.planCard(t,18,Array(18).fill(5));
 assert.equal(full.pts,36);assert.equal(full.adjusted,90);
 assert.equal(W.adjustedFromPoints(t,18,36),full.adjusted);
});
test('practice nine, plus allocation and limits of total point conversion',()=>{
 const t=W.rating(tee(9),9);
 const nine=W.planCard(t,-1,Array(9).fill(4));
 assert.equal(nine.pts,17);assert.equal(nine.rows[8].strokesGiven,-1);
 assert.equal(W.adjustedFromPoints(t,-1,17),36);
 assert.equal(W.adjustedFromPoints(t,-1,1000),null);
 const t18=W.rating(tee());
 assert.equal(W.stablefordRange(t18,56),null);
 assert.equal(W.adjustedFromPoints(t18,56,36),null);
});
test('scorecard summary and archived calculation share the same cap; partial score is never a round SD',()=>{
 const r=archived([13,'X',...Array(16).fill('')],1);
 let c=W.scorecard(r);
 assert.equal(c.count,2);assert.equal(c.shots,13);assert.equal(c.x,1);assert.equal(c.partial,14);
 assert.equal(c.gbe,null);assert.equal(c.sd,null);
 r.scores.fill(4,2);c=W.scorecard(r);
 assert.equal(c.gbe,78);assert.equal(c.sd,6);assert.equal(W.validate(r).gbe,c.gbe);
});
test('explicit unestablished index applies par plus five, regardless of friendly handicap or missing SI',()=>{
 const r=archived([13,'X',...Array(16).fill(4)],1,tee(18,{idx:[]}),{hcp:0,noEstablishedHandicap:true});
 let c=W.scorecard(r);
 assert.equal(c.ch,null);assert.equal(c.playHI,null);assert.equal(c.gbe,82);assert.equal(c.sd,10);
 assert.equal(W.validate(r).gbe,82);assert.equal(c.pccAssumed,true);
 r.c.cr=null;c=W.scorecard(r);assert.equal(c.gbe,82);assert.equal(c.sd,null);assert.equal(c.reason,'rating');
 r.c.pars[0]=null;c=W.scorecard(r);assert.equal(c.gbe,null);assert.equal(c.gbeReason,'par');
 assert.equal(W.scorecard(archived(Array(18).fill(5),1,tee(),{hcp:''})).gbe,null);
});
test('nine-hole first score can show adjusted gross but no expected differential without HI',()=>{
 const r=archived([13,...Array(8).fill(4)],1,tee(9),{hcp:null,noEstablishedHandicap:true});
 const c=W.scorecard(r);
 assert.equal(c.gbe,41);assert.equal(c.sd,null);assert.equal(c.reason,'hi');
});
test('Garmin and DGV mixed-language tee names count once in the 20-score window',()=>{
 const s=[12,...Array(17).fill(5)];
 const a=archived(s,30,tee(18,{tee:'Herren Gelb'}),{dgvRound:{id:'dgv-1'}});
 const b=archived(s,30,tee(18,{tee:'Yellow – Garmin'}),{garminId:'g'});
 const early=Array.from({length:19},(_,i)=>archived(Array(18).fill(5),i+1));
 const cards=[a,b,...early],snapshot=JSON.stringify(cards);
 for(const list of [cards,[...cards].reverse()]){
   const {state,duplicates}=W.build(list,'own');
   assert.equal(state.count,20);assert.equal(duplicates.length,1);
   assert.equal(state.window[0].date,date(1));
   assert.equal(state.window.at(-1).sd,20);
   assert.equal(state.window.at(-1).gbe,92);
 }
 assert.equal(JSON.stringify(cards),snapshot);
 const t=W.rating(a.c);
 assert.equal(W.planCard(t,18,s).pts,34);
 assert.equal(W.adjustedFromPoints(t,18,34),92);
});
test('tee alias avoids cross-category, rating, layout, score, and distinct ID collisions',()=>{
 const s=[12,...Array(17).fill(5)];
 const a=archived(s,30,tee(18,{tee:'Herren Gelb'}),{dgvRound:{id:'dgv-1'}});
 const garmin=(c={},r={})=>archived(s,30,tee(18,{tee:'Yellow – Garmin',...c}),{garminId:'g',...r});
 const variations=[
   garmin({tee:'Ladies Yellow'}),
   garmin({tee:'Yellow Damen'}),
   garmin({slope:114}),
   garmin({idx:[2,1,...Array.from({length:16},(_,i)=>i+3)]}),
   garmin({tee:'Yellow Tournament'}),
   garmin({},{scores:[11,6,...s.slice(2)]}),
   garmin({},{date:date(31)}),
   {...a,dgvRound:{id:'dgv-2'}}
 ];
 variations.forEach((b,i)=>{
   assert.equal(W.build([a,b],'own').state.count,2,'variant '+i);
 });
 const unknown=garmin({},{scores:[null,...s.slice(1)]});
 assert.equal(W.build([a,unknown],'own').duplicates.length,0);
 assert.equal(W.build([a,garmin(),{...a,dgvRound:{id:'dgv-2'}}],'own').state.count,2);
});
test('each handicap category has its own last 20 and initial table, without archive writes',()=>{
 const scores=n=>Array(18).fill(n);
 const qualifying=Array.from({length:22},(_,i)=>archived(scores(i<2?6:5),i+1,tee(),{roundType:i===21?'rpr':'tournament'}));
 const casual=Array.from({length:4},(_,i)=>archived(scores(6),i+40,tee(),{roundType:'casual'}));
 const unknown=archived(scores(5),45);
 const invalid=archived(scores(5),46,tee(18,{cr:null}),{roundType:'casual',ph:18});
 const guest=archived(scores(4),48,tee(),{roundType:'casual',ownerId:'not-own'});
 const input=[...qualifying,...casual,unknown,invalid,guest],snapshot=JSON.stringify(input);
 const bundle=W.build(input,'own'),groups=W.handicapCategories(bundle);
 assert.equal(groups.all.state,bundle.state);
 assert.equal(groups.all.rounds.length,28);
 assert.equal(groups.all.state.count,27);
 assert.equal(groups.qualifying.rounds.length,22);
 assert.equal(groups.qualifying.state.count,22);
 assert.equal(groups.qualifying.state.window[0].date,date(3));
 assert.equal(groups.qualifying.state.used.length,8);
 assert.equal(groups.qualifying.state.hi,18);
 assert.equal(groups.nonqualifying.rounds.length,6);
 assert.equal(groups.nonqualifying.state.count,5);
 assert.equal(groups.nonqualifying.state.used.length,1);
 assert.equal(groups.nonqualifying.state.hi,18);
 assert.equal(groups.nonqualifying.rounds.at(-1).result.reason,'rating');
 assert.equal(groups.nonqualifying.rounds.at(-1).result.netPoints,36);
 assert.equal(JSON.stringify(input),snapshot);
 const next=W.handicapCategories(W.build(input.filter(r=>r!==casual[0]).map(r=>r===unknown?{...r,roundType:'rpr'}:r),'own'));
 assert.equal(next.qualifying.rounds.length,23);
 assert.equal(next.nonqualifying.state.count,3);
 assert.equal(W.handicapCategories(W.build([],null)).all.state.hi,null);
});
test('category uses explicit DGV evidence, includes RPR, and does not guess from an importer label',()=>{
 const s=Array(18).fill(5),make=(i,dgvRound,roundType='tournament')=>archived(s,i,tee(),{dgvRound,roundType});
 const a=make(1,{id:'a',handicapRelevant:true}),b=make(2,{id:'b',handicapRelevant:false});
 const c=make(3,{id:'c',dgvFormatCode:'RPR'}),d=make(4,{id:'d',dgvFormatCode:'E'});
 const clone=archived(s,1,tee(),{roundType:'casual',garminId:'garmin-a'});
 const other=archived(s,5,tee(),{roundType:'tournament',garminId:'g2'});
 const conflict=archived(s,5,tee(),{roundType:'casual'});
 const bundle=W.build([a,b,c,d,clone,other,conflict],'own'),g=W.handicapCategories(bundle);
 assert.equal(bundle.duplicates.length,2);
 assert.deepEqual(g.qualifying.rounds.map(x=>x.r.dgvRound.id),['a','c']);
 assert.deepEqual(g.nonqualifying.rounds.map(x=>x.date),[date(2),date(4),date(5)]);
 assert.equal(g.nonqualifying.rounds.length+g.qualifying.rounds.length,g.all.rounds.length);
 assert.deepEqual(g.all.rounds.filter(x=>x.roundCategory==='unknown').map(x=>x.date),[date(4),date(5)]);
});
test('archive net points use playing allowance and trust only unchanged DGV points',()=>{
 const a=archived(Array(18).fill(5),1,tee(),{ph:18});
 assert.equal(W.scorecard(a).netPoints,36);
 assert.equal(W.scorecard({...a,ph:0}).netPoints,18);
 assert.equal(W.scorecard({...a,ph:null}).netPoints,null);
 assert.equal(W.scorecard({...a,scores:[null,...a.scores.slice(1)]}).netPoints,null);
 const d={id:'import',playingHandicap:18,scorecardTotals:{stablefordNet:34},holes:a.scores.map((strokes,i)=>({number:i+1,strokes,par:4,strokeIndex:i+1}))};
 assert.equal(W.scorecard({...a,dgvRound:d}).netPoints,34);
 const edited={...a,scores:[4,...a.scores.slice(1)],dgvRound:d};
 assert.equal(W.scorecard(edited).netPoints,37);
 const nine=archived(Array(9).fill(5),2,tee(9),{holeCount:9,ph:9});
 assert.equal(W.scorecard(nine).netPoints,18);
});
test('only corroborated unchanged historical DGV nine-hole cards retain their published SD and nine-hole gross',()=>{
 const c=tee(9,{cr:36.1,slope:128}),scores=[6,7,6,4,6,7,5,6,6];
 const d={id:'historic-test',date:'2023-07-01',tee:'Yellow',holeCount:9,handicapRelevant:true,handicapIndex:22.1,
   courseRating:36.1,slope:128,scoreDifferential:27.2,handicapRecordAdjustedGross:103,
   scorecardTotals:{adjustedGross:54},
   holes:scores.map((strokes,i)=>({number:i+1,strokes,par:4,strokeIndex:i+1}))};
 const a=archived(scores,1,c,{date:d.date,holeCount:9,hcp:22.1,dgvRound:d});
 const v=W.scorecard(a);
 assert.equal(v.sd,27.2);assert.equal(v.gbe,54);assert.equal(v.historicalDgvSD,true);assert.equal(v.pccAssumed,false);
 assert.equal(W.handicapCategories(W.build([a],'own')).qualifying.state.window[0].sd,27.2);
 for(const changed of [
  {...a,scores:[7,...a.scores.slice(1)]},
  {...a,date:'2023-07-02'},
  {...a,hcp:24},
  {...a,c:{...c,tee:'Blau'}},
  {...a,c:{...c,cr:36.2}},
  {...a,dgvRound:{...d,scoreDifferential:25.2}},
  {...a,dgvRound:{...d,handicapRecordAdjustedGross:null}},
  {...a,dgvRound:{...d,handicapRelevant:false}},
  {...a,date:'2024-04-01',dgvRound:{...d,date:'2024-04-01'}}
 ]){
  const r=W.scorecard(changed);assert.notEqual(r.historicalDgvSD,true);assert.equal(r.pccAssumed,true);
 }
 assert.equal(a.dgvRound.scoreDifferential,27.2);
});

test('the all-time personal leaderboard ignores the 20-round window, ESR and round type',()=>{
 const par=Array(18).fill(4),bogey=Array(18).fill(5),worse=Array(18).fill(6);
 const oldest=archived(par,1,tee(18,{name:'Old best'}),{roundType:'casual'});
 const same=archived(par,2,tee(18,{name:'Recent tie'}),{roundType:'rpr'});
 const subsequent=Array.from({length:22},(_,i)=>archived(bogey,i+3,tee(),{ph:18}));
 const ownRecent=archived([...bogey.slice(0,10),...par.slice(10)],30,tee(),{roundType:'tournament'});
 const foreign=archived(Array(18).fill(3),34,tee(),{ownerId:'guest'});
 const invalid=archived(par,35,tee(18,{cr:null}));
 const duplicate=JSON.parse(JSON.stringify(oldest));
 const archive=[invalid,foreign,ownRecent,duplicate,...subsequent,same,oldest];
 const fingerprint=JSON.stringify(archive),bundle=W.build(archive,'own'),before=JSON.stringify(bundle.state);
 assert.equal(bundle.state.window.length,20);
 assert.ok(bundle.state.window.some(x=>x.esr<0));
 const ranks=W.rankedDifferentials(bundle);
 assert.equal(ranks.length,25);
 assert.deepEqual(ranks.slice(0,3).map(x=>[x.rank,x.entry.r.c.name,x.entry.result.sd]),[[1,'Recent tie',0],[1,'Old best',0],[3,'Test Club',10]]);
 assert.ok(ranks.some(x=>!bundle.state.window.some(e=>e.key===x.entry.key)));
 assert.equal(ranks[2].entry.result.sd,10);
 assert.equal(ranks.filter(x=>x.entry.r.c.name==='Old best').length,1);
 assert.equal(JSON.stringify(archive),fingerprint);
 assert.equal(JSON.stringify(bundle.state),before);
 assert.equal(W.rankedDifferentials(W.build([foreign,invalid],'own')).length,0);
 assert.equal(W.rankedDifferentials(W.build([archived(worse,1)],null)).length,0);
});
