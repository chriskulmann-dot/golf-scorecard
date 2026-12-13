'use strict';
const {test}=require('node:test'),A=require('node:assert/strict'),C=require('./dgv-card.js');
const horizontal=[
  'Golfplatz: Test Golfclub', 'Turnier: Sommerturnier','Datum: 09.10.2026','HCPI: +2,1 CR: 71,6 Slope: 120 PH: -2',
  'Loch 1 2 3 4 5 6 7 8 9','Par 4 3 4 4 5 4 3 4 4','SI 1 3 5 7 9 11 13 15 17',
  'Score 4 3 4 4 5 8 X – 4','Vorgabeschläge 1 0 1 1 2 1 0 1 1','GBE 4 3 4 4 5 6 5 4 4 39'
].join('\n');
const d=()=>C.decode(horizontal).draft;
test('separates actual strokes, pick-ups, strokes received, SI and adjusted gross',()=>{
  const r=d(); A.equal(r.date,'2026-10-09');A.equal(r.hcp,'+2,1');A.equal(r.cr,'71,6');A.equal(+r.gbe,39);
  A.deepEqual(r.holes[5],{no:6,par:4,si:11,strokes:8,allowance:1,adjusted:6});
  A.equal(r.holes[6].strokes,'X'); A.equal(r.holes[7].strokes,null);
});
test('vertical scorecard recognized without converting adjusted gross to actual strokes',()=>{
  const q=C.decode('Loch  Par  SI  GBE  Score\n10  4  1  6  9\n11  3  7  4  –').draft;
  A.equal(q.holes[0].strokes,9);A.equal(q.holes[1].strokes,null);
  A.equal(q.holes[1].adjusted,4);
});
test('positioned blank and optional total do not move a following score',()=>{
  const line=(label,tokens)=>[{text:label,x:10,w:65,h:20},...tokens.map(([n,i])=>({text:String(n),x:125+i*55,w:15,h:20}))];
  const rows=[line('Loch',[...Array.from({length:9},(_,i)=>[i+1,i]),['Gesamt',9]]),
    line('Score',[[5,0],[3,2],[6,3],[X(),8],[54,9]]),line('GBE',[[5,0],[3,2],[5,3],[6,8],[45,9]])];
  function X(){return 'X'}
  const draft=C.decode(C.layoutText(rows)).draft;
  A.deepEqual(draft.holes.map(h=>[h.no,h.strokes,h.adjusted]),[[1,5,5],[3,3,3],[4,6,5],[9,'X',6]]);
  A.equal(+draft.gbe,45);
});
test('competing scores from two tables are not mixed',()=>{
  const q=C.decode(horizontal+'\nLoch 1 2 3 4 5 6 7 8 9\nScore 9 9 9 9 9 9 9 9 9');
  A.equal(q.ambiguous,true);A.deepEqual(q.draft.holes,[]);
});
test('unique history fills absent values, never uses a nine-hole sheet extended GBE',()=>{
  const data={archive:[],dgvHistory:[{ownerId:'a',club:'Test Golfclub e.V.',event:'Sommerturnier',date:'09.10.2026',format:'RPR',hcp:22,holes:9,gbe:93,tee:'Gelb',cr:36,slope:112}]};
  const rows=C.historyFor(data,'a'),r=C.candidate({...d(),date:'',hcp:'',cr:'',slope:'',gbe:'',ph:''},rows);
  A.equal(r.date,'2026-10-09');A.equal(r.cr,36);A.equal(r.gbe,undefined);A.equal(r.roundType,'rpr');
  A.equal(C.candidate({...d(),date:''},[...rows,{...rows[0],date:'2026-10-10'}]),null);
});
test('only missing actual strokes merge; duplicates and conflicts cannot change archive or DGV',()=>{
  const p={profile:{id:'a',name:'Tester'},archive:[],dgvHistory:[{ownerId:'a',hcp:21}]},r=d();
  const n=C.plan(r,p,'a');A.equal(n.code,'add');A.equal(n.row.hcp,-2.1);
  A.equal(n.row.dgvCardImport.gbe,39);A.equal(n.row.scores[5],8);A.equal(n.row.scores[7],'');
  p.archive=[n.row];A.equal(C.plan(r,p,'a').code,'duplicate');
  p.archive[0]={...n.row,scores:[...n.row.scores]};p.archive[0].scores[5]='';
  const before=JSON.stringify(p),m=C.plan(r,p,'a');A.equal(m.count,1);A.equal(m.row.scores[5],8);A.equal(JSON.stringify(p),before);
  r.holes[0].strokes=9;A.equal(C.plan(r,p,'a').code,'conflict');
  A.equal(C.plan(r,p,'b').code,'profile');
});
test('rejects incomplete layout, invalid dates, duplicate SI and summaries with no scores',()=>{
  const data={profile:{id:'a'},archive:[]};
  A.equal(C.plan({...d(),date:'2026-02-31'},data,'a').code,'required');
  A.equal(C.plan({...d(),holes:d().holes.slice(1)},data,'a').code,'layout');
  const r=d();r.holes[1].si=1;A.equal(C.plan(r,data,'a').code,'indices');
  const q=d();q.holes.forEach(h=>h.strokes=null);A.equal(C.plan(q,data,'a').code,'scores');
});
test('Golf.de single-hole scoring view keeps own score separate from CHCP and SI',()=>{
  const r=C.decode('Scorekarte\nMEIN SCORE gelb\n465 m\n6\nBOGEY\nLOCH PAR CHCP HCP\n18 5 1 6').draft;
  A.deepEqual(r.holes,[{no:18,par:5,si:6,strokes:6,allowance:1,adjusted:null}]);
});
