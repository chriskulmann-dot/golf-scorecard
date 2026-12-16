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
const clubOnly=()=>({club:'Test Links',country:'United Kingdom',architect:'Jane Golf',city:'Test Town',tee:'Gelb',cr:72,slope:122,
  holes:Array.from({length:18},(_,i)=>({no:i+1,par:4,si:i+1,strokes:null}))});
test('an empty 18-hole club card may be saved only as a playable tee',()=>{
  const d=clubOnly(),p=C.coursePlan(d,[]);
  A.equal(p.code,'courseAdd');A.equal(p.course.architect,'Jane Golf');A.equal(p.course.location,'Test Town');
  A.equal(C.plan(d,{archive:[],profile:{id:'a'}},'a').code,'required');
  A.equal(C.achievements(d).played,0);A.equal(C.achievements(d).birdies,0);
  A.equal(C.coursePlan({...d,holes:d.holes.slice(0,9)},[]).code,'courseLayout');
  A.equal(C.coursePlan({...d,cr:''},[]).code,'courseIncomplete');
});
test('course plan dedupes equivalent tees, rejects incompatible data, and keeps separate locales',()=>{
  const d=clubOnly(),p=C.coursePlan(d,[]),base=p.course;
  A.equal(C.coursePlan(d,[base]).code,'courseExists');
  A.equal(C.coursePlan({...d,slope:130},[base]).code,'courseConflict');
  A.equal(C.coursePlan({...d,country:'United States'},[base]).code,'courseAdd');
  A.equal(C.coursePlan({...d,country:''},[base,{...base,country:'United States'}]).code,'courseAmbiguous');
});
test('apply saved tee fills only reviewed blanks and no unplayed hole creates an achievement',()=>{
  const d=clubOnly(),p=C.coursePlan(d,[]),origin=JSON.stringify(d);
  const x=C.applyTee({...d,cr:'',country:''},p.course);
  A.equal(x.cr,d.cr);A.equal(x.country,d.country);
  x.holes[0].strokes=3;x.holes[1].strokes='X';x.holes[1].adjusted=4;x.holes[2].strokes=1;
  A.deepEqual(C.achievements(x),{played:2,pars:0,birdies:1,eagles:0,albatrosses:1,hio:1,strokes:4,complete:false});
  A.equal(JSON.stringify(d),origin);
  const r=C.plan({...x,date:'2026-12-10'},{profile:{id:'a',name:'Tester'},archive:[]},'a');
  A.equal(r.row.c.architect,'Jane Golf');A.equal(r.row.c.country,'United Kingdom');
});
test('blank vertical club card extracts par and SI without a score column',()=>{
  const d=C.decode('Golfplatz: Test Links\nLand: Deutschland\nArchitekt: Jane Golf\nLoch  Par  SI  gelb\n1  4  2  409\n2  3  1  152').draft;
  A.equal(d.country,'Deutschland');A.equal(d.architect,'Jane Golf');
  A.deepEqual(d.holes.map(h=>[h.par,h.si,h.strokes]),[[4,2,null],[3,1,null]]);
});

const hole19Overview=[
 '22:17 6 4 €','< Rundenüberblick :','HOLE19','19.09.2026',
 'Golfclub Markkleeberg (18)  97”','18 HOLES PAR: 68 TEE: YELLOW 5044  M  z','STBFORD "Aa'
].join('\n');
test('Hole19 overview separates club, tee and listed course par; never treats total strokes as hole scores',()=>{
 const {draft}=C.decode(hole19Overview,[{club:'Golfclub Markkleeberg',date:'2026-09-19',tee:'Weiß'}]);
 A.equal(draft.club,'Golfclub Markkleeberg');A.equal(draft.date,'2026-09-19');A.equal(draft.tee,'YELLOW');
 A.equal(draft.hole19.par,68);A.equal(draft.gbe,'');A.deepEqual(draft.holes,[]);
});
test('Hole19 metadata does not replace real hole scores or arbitrate conflicting headings',()=>{
 const suffix=['Loch 1 2 3 4 5 6 7 8 9','Par 4 3 4 4 5 4 3 4 4','Score 4 3 4 4 5 8 X – 4'].join('\n');
 const found=C.decode(hole19Overview+'\n'+suffix).draft;
 A.equal(found.holes.find(h=>h.no===6).strokes,8);A.equal(found.holes.find(h=>h.no===8).strokes,null);
 A.equal(C.decode(hole19Overview+'\nAnderer Golfclub (18) 90\n18 HOLES PAR: 72 TEE: WHITE 6000 M').draft.hole19,undefined);
});
test('Local club suggestions resolve short OCR names and aliases without forcing one homonym',()=>{
 const a={name:'Golfclub Markkleeberg e.V.',country:'DE'};
 const b={name:'Markkleeberg Golf and Country Club',country:'US'};
 const c={name:'GolfPark Leipzig',aliases:['Leipzig Championship']};
 A.deepEqual(C.courseSuggestions('Markkleeberg',[a,b,c]),[a,b]);
 A.deepEqual(C.courseSuggestions('Golfclub Markkleeberg',[a,b,c]),[a]);
 A.deepEqual(C.courseSuggestions('Leipzig Championship',[a,b,c]),[c]);
 A.deepEqual(C.courseSuggestions('Guavaberry',[a,b,c]),[]);
});

const rowCells=(cells)=>cells.flatMap(([col,text])=>text==null?[]:[{x:col-4,w:8,h:12,text:String(text)}]);
const block=(start,strokes,total)=>[
 rowCells([[20,'HOLE'],...Array.from({length:9},(_,i)=>[70+32*i,start+i]),[358,start===1?'OUT':'IN']]),
 rowCells([[20,'PAR'],...strokes.map((_,i)=>[70+32*i,i===2?3:4]),[358,35]]),
 rowCells([...strokes.map((v,i)=>[70+32*i,v]),[358,total]])
];
const reference=[6,5,4,7,9,5,5,3,5,6,4,5,5,7,5,6,4,6];
test('Hole19 grid uses the hole-number columns, strips score wrappers, ignores net points and checks front, back and total',()=>{
 const edited=[...reference];edited[3]='[7]';edited[7]='③';edited[12]='(5)';
 const d=C.hole19Grid([...block(1,edited.slice(0,9),'49+15'),...block(10,edited.slice(9),'48')],'HOLE19\nTOTAL 97 +29 33 pts');
 A.deepEqual(d.holes.map(h=>h.strokes),reference);
 A.deepEqual(d.hole19Checks,{front:49,back:48,total:97,net:33});
 A.deepEqual(C.hole19Review(d).map(x=>[x.sum,x.mismatch]),[[49,false],[48,false],[97,false]]);
 const tee={tee:'Gelb',pars:Array(18).fill(4),idx:Array.from({length:18},(_,i)=>i+1)};
 A.deepEqual(C.applyTee(d,tee).holes.map(h=>h.strokes),reference);
});
test('Missing Hole19 digits stay blank at their own column; mismatches are flagged instead of corrected from totals',()=>{
 const scores=[5,null,9,6,3,4,4,5,6];
 const first=C.hole19Grid(block(1,scores,47),'HOLE19');
 A.deepEqual(first.holes.map(h=>h.strokes),scores);
 A.equal(C.hole19Review(first)[0].complete,false);
 const second=C.hole19Grid(block(10,[4,4,4,4,4,4,5,4,4],37),'HOLE19');
 A.equal(C.hole19Review(second)[0].mismatch,false);
 second.holes[6].strokes=6;
 A.equal(C.hole19Review(second)[0].mismatch,true);
});
test('Equally plausible conflicting image passes are left blank and putts are not used as scores',()=>{
 const a=C.hole19Grid(block(1,[5,4,4,4,4,4,4,4,4],null),'HOLE19');
 const b=C.hole19Grid(block(1,[4,5,4,4,4,4,4,4,4],null),'HOLE19');
 A.deepEqual(C.pickHole19Grid([a,b]).holes.slice(0,3).map(h=>h.strokes),[null,null,4]);
 const onlyPar=block(1,[4,4,4,4,4,4,4,4,4],36).slice(0,2);
 A.equal(C.hole19Grid([...onlyPar,rowCells([[20,'Putts'],...Array.from({length:9},(_,i)=>[70+32*i,2])])],'HOLE19'),null);
});

test('Hole19 photo overview anchors two score strips using their shared divider',()=>{
  for(const scale of [1,2]){
    const w=600*scale,h=420*scale,px=new Uint8ClampedArray(w*h*4).fill(255);
    const draw=(y,x0,x1)=>{for(let x=x0;x<x1;x++)px[(y*w+x)*4]=0;};
    const left=29*scale,right=570*scale,top=121*scale,pitch=72*scale,divider=498*scale;
    for(const y of [top,top+pitch]){
      // Split a rule like a bright region of a real course photo.
      draw(y,left,250*scale);draw(y,265*scale,right);
      for(let j=y+Math.ceil(pitch*.18);j<y+pitch*.86;j++)draw(j,divider,divider+1);
    }
    A.deepEqual(C.hole19OverviewFrame(px,w,h),{left,right,top,second:top+pitch,pitch,divider});
    for(let j=top+pitch+10;j<h;j++)px[(j*w+divider)*4]=255;
    A.equal(C.hole19OverviewFrame(px,w,h),null);
  }
});
