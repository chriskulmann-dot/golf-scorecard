/* Golfbag WHS model. Pure functions; no storage/network. See WHS.md. */
(function(root,factory){
  const engine=factory();
  if(typeof module==='object'&&module.exports)module.exports=engine;else root.GolfbagWHS=engine;
})(globalThis,()=>{
'use strict';
const dayMs=86400000;
const number=v=>typeof v==='number'&&Number.isFinite(v)?v:typeof v==='string'&&/^[+-]?\d+(?:[.,]\d+)?$/.test(v.trim())?Number(v.trim().replace(',','.')):null;
const index=v=>{
  if(typeof v==='string'&&v.trim().startsWith('+'))return checked(-Number(v.trim().slice(1).replace(',','.')));
  return checked(number(v));
};
const checked=v=>v!=null&&Number.isFinite(v)&&v<=54&&v>=-54?v:null;
const round=(x,d=1)=>{
  const k=10**d,r=Math.floor(x*k+0.5+1e-10)/k;
  return Object.is(r,-0)?0:r;
};
const int=v=>Number.isInteger(v)?v:null;
const sum=a=>a.reduce((x,y)=>x+y,0);
const date=v=>{
  const input=String(v??'').trim(),local=input.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  const s=local?local[3]+'-'+local[2].padStart(2,'0')+'-'+local[1].padStart(2,'0'):input.match(/^\d{4}-\d{2}-\d{2}(?=$|T| )/)?.[0];
  if(!s)return '';
  const ms=Date.parse(s+'T00:00:00Z');
  return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===s?s:'';
};
const score=v=>v==='X'?'X':int(number(v))>=1&&number(v)<=99?number(v):null;
function holeLayout(c={},holes=18,offset=0){
  if((holes!==9&&holes!==18)||!Array.isArray(c.pars))return null;
  const pars=c.pars.slice(c.pars.length===holes?0:offset,(c.pars.length===holes?0:offset)+holes).map(number);
  if(pars.length!==holes||pars.some(p=>!Number.isInteger(p)||p<3||p>6))return null;
  const idx=Array.isArray(c.idx)?c.idx:[];
  const ranks=idx.slice(idx.length===holes?0:offset,(idx.length===holes?0:offset)+holes).map(number);
  const ranksValid=ranks.length===holes&&new Set(ranks).size===holes&&ranks.every(i=>Number.isInteger(i)&&i>=1&&i<=18);
  const order=[...ranks].sort((a,b)=>a-b);
  return {holes,par:sum(pars),pars,si:ranksValid?ranks.map(r=>order.indexOf(r)+1):null};
}
function rating(c={},holes=18,offset=0,requireSI=true){
  const layout=holeLayout(c,holes,offset),cr=number(c.cr),slope=number(c.slope);
  if(!layout||(requireSI&&!layout.si)||cr==null||(holes===9?(cr<20||cr>=50):(cr<50||cr>100))||
     !Number.isInteger(slope)||slope<55||slope>155)return null;
  // Keep the property order used by the course selector's rating signature.
  return {holes,cr,slope,par:layout.par,pars:layout.pars,si:layout.si};
}
function courseHandicap(hi,tee){
  return hi==null?null:round((tee.holes===9?round(hi/2):hi)*tee.slope/113+tee.cr-tee.par,0);
}
function strokes(ch,si,n){
  return ch>=0?Math.floor(ch/n)+(si<=ch%n?1:0):(-(Math.floor(-ch/n)+(si>n-(-ch%n)?1:0))||0);
}
function ceilings(tee,ch){
  return tee.pars.map((p,i)=>ch==null?p+5:Math.min(ch>54&&tee.holes===18?p+5:Infinity,p+2+strokes(ch,tee.si[i],tee.holes)));
}
// Stableford allocation uses the Course Handicap in this simulated round.
function planCard(tee,ch,values){
  const caps=ceilings(tee,ch);
  const rows=tee.pars.map((par,i)=>{
    const strokesGiven=strokes(ch,tee.si[i],tee.holes);
    const netPar=par+strokesGiven,base=netPar+2,gross=score(values?.[i]);
    const pts=gross==null?null:gross==='X'?0:Math.max(0,base-gross);
    const adjusted=gross==null?null:gross==='X'?caps[i]:Math.min(gross,caps[i]);
    return {par,strokesGiven,netPar,base,cap:caps[i],gross,pts,adjusted};
  });
  const filled=rows.filter(r=>r.gross!=null).length;
  return {rows,filled,pts:sum(rows.map(r=>r.pts??0)),adjusted:filled===tee.holes?sum(rows.map(r=>r.adjusted)):null};
}
function stablefordRange(tee,ch){
  const {rows}=planCard(tee,ch,[]);
  // A special per-hole cap or nonpositive scoring allowance can break the
  // one-to-one equivalence. In this case only a hole-by-hole score is safe.
  if(rows.some(r=>r.base!==r.cap||r.cap<1||r.cap>99))return null;
  const zero=sum(rows.map(r=>r.base));
  return {zero,max:zero-tee.holes};
}
function adjustedFromPoints(tee,ch,points){
  const range=stablefordRange(tee,ch);
  return range&&Number.isInteger(points)&&points>=0&&points<=range.max?range.zero-points:null;
}
const expectedNine=hi=>(hi*1.04+2.4)/2;
function differential(gbe,tee,hi,pcc=0,pccNine=null){
  if(tee.holes===9&&hi==null)return null;
  const adjustment=tee.holes===9?(pccNine??pcc/2):pcc;
  const raw=(gbe-tee.cr-adjustment)*113/tee.slope+(tee.holes===9?expectedNine(hi):0);
  return {raw,sd:round(raw)};
}
function olderTable(n){
  if(n>=20)return [8,0]; if(n===19)return [7,0]; if(n>=17)return [6,0]; if(n>=15)return [5,0]; if(n>=12)return [4,0];
  if(n>=9)return [3,0]; if(n>=7)return [2,0]; if(n===6)return [2,-1]; if(n===5)return [1,0]; if(n===4)return [1,-1]; return [1,-2];
}
function capIndex(raw,low){
  if(low==null||raw<=low+3)return {hi:Math.min(54,round(raw)),cap:''};
  const softened=low+3+(raw-low-3)/2;
  return {hi:Math.min(54,round(Math.min(low+5,softened))),cap:softened>low+5?'hard':'soft'};
}
const empty=()=>({window:[],history:[],hi:null,low:null,used:[],count:0,cap:'',dropped:null});
function append(state,entry,history=true){
  const dropped=state.window.length===20?state.window[0]:null;
  let current=[...state.window.slice(-19),{...entry,esr:0}];
  const spread=entry.playHI==null?0:entry.playHI-entry.raw;
  const reduce=spread+1e-9>=10?2:spread+1e-9>=7?1:0;
  if(reduce)current=current.map(row=>({...row,esr:row.esr-reduce}));
  const [take,adjust]=olderTable(current.length);
  const best=[...current].reverse().sort((a,b)=>(a.sd+a.esr)-(b.sd+b.esr)).slice(0,take);
  const avg=round(sum(best.map(r=>r.sd+r.esr))/take+adjust);
  const cap=capIndex(avg,current.length===20?state.low:null);
  if(!history)return {...state,...cap,used:best.map(r=>r.key),window:current,count:state.count+1,dropped,entry:current.at(-1)};
  // Once established, use the low anchored to the previous scored date for
  // this update, then re-anchor for the next update (Rule 5.7).
  const nextHistory=[...state.history,{date:entry.date,hi:cap.hi}];
  const min=Date.parse(entry.date)-365*dayMs;
  const candidates=nextHistory.filter(r=>Date.parse(r.date)>=min).map(r=>r.hi);
  const low=current.length===20?Math.min(...candidates):null;
  return {...cap,window:current,history:nextHistory,low,used:best.map(r=>r.key),count:state.count+1,dropped,entry:current.at(-1)};
}
function parts(r){
  const d=r.dgvRound||{},c=r.c||{};
  const explicit=number(d.holeCount??r.holeCount??c.holeCount);
  const n=explicit??(c.pars?.length===9||r.scores?.length===9?9:18);
  const nums=Array.isArray(d.holes)?d.holes.map(h=>h.number):[];
  const back=n===9&&(r.nineSide==='back'||nums.length===9&&[...nums].sort((a,b)=>a-b).every((x,i)=>x===i+10));
  const offset=back?9:0;
  const scores=Array.from({length:n===9?9:18},(_,i)=>score(r.scores?.[(r.scores?.length===n?0:offset)+i]));
  return {d,c,n,offset,scores};
}
function scorecard(r,priorHI=null){
  const {d,c,n,offset,scores}=parts(r),day=date(r.date);
  const blanks={date:day,n,scores,count:0,shots:0,x:0,gross:null,gbe:null,partial:null,sd:null,raw:null,netPoints:null,netImported:false};
  if(n!==9&&n!==18)return {...blanks,reason:'holes'};
  const noHI=r.noEstablishedHandicap===true;
  const tee=rating(c,n,offset,!noHI);
  const ownHI=noHI?null:index(r.hcp)??index(d.handicapIndex),playHI=noHI?null:ownHI??priorHI;
  const layout=holeLayout(c,n,offset);
  const sameHoles=layout?.si&&d.id&&d.holes?.length===n&&
    Array.from({length:n},(_,i)=>d.holes.find(h=>h.number===i+offset+1)).every((h,i)=>h&&layout.pars[i]===number(h.par)&&number(c.idx?.[(c.idx.length===n?0:offset)+i])===number(h.strokeIndex)&&
      scores[i]===score(h.strokes??(h.scoreStatus==='picked_up_or_struck'?'X':null)));
  const sameDGV=!noHI&&tee&&sameHoles&&number(d.courseRating)===tee.cr&&number(d.slope)===tee.slope;
  const registeredCH=sameDGV?int(number(d.courseHandicap)):null;
  const ch=noHI||!tee?null:registeredCH??courseHandicap(playHI,tee);
  const recorded=scores.filter(s=>s!=null),count=recorded.length,shots=sum(recorded.filter(s=>typeof s==='number')),x=recorded.filter(s=>s==='X').length;
  const gross=count===n&&x===0?shots:null;
  const recordedPH=int(number(r.ph)),dgvPH=int(number(d.playingHandicap)),ph=recordedPH??(sameHoles?dgvPH:null);
  const sourceNet=int(number(d.scorecardTotals?.stablefordNet));
  const netImported=Boolean(sameHoles&&sourceNet!=null&&sourceNet>=0&&(recordedPH==null||recordedPH===dgvPH));
  const netPoints=netImported?sourceNet:count===n&&layout?.si&&ph!=null&&Math.abs(ph)<=100?planCard(layout,ph,scores).pts:null;
  // The first-score maximum uses par alone. Do not invent ratings, SI
  // or a starting index when they are absent from the scorecard.
  const pars=Array.from({length:n},(_,i)=>number(c.pars?.[(c.pars?.length===n?0:offset)+i]));
  const firstPars=pars.every(p=>Number.isInteger(p)&&p>=3&&p<=6)?pars:null;
  const base=noHI?(firstPars?{holes:n,pars:firstPars}:null):tee&&ch!=null?tee:null;
  const caps=base?ceilings(base,ch):null;
  const partial=caps&&count?sum(scores.map((s,i)=>s==null?0:s==='X'?caps[i]:Math.min(s,caps[i]))):null;
  let gbe=count===n?partial:null,importedGBE=false;
  if(gbe==null){
    // Nine-hole Handicap History Sheet GBE is often already extended to 18.
    const cert=sameDGV?int(number(n===9?d.scorecardTotals?.adjustedGross:d.handicapRecordAdjustedGross??d.scorecardTotals?.adjustedGross)):null;
    if(cert!=null&&cert>=n&&(!caps||cert<=sum(caps))){gbe=cert;importedGBE=true;}
  }
  const validPcc=[-1,0,1,2,3],knownPcc=number(r.pcc??d.pcc),pcc=validPcc.includes(knownPcc)?knownPcc:0;
  const p9=number(r.pcc9??d.pcc9),pcc9=n===9&&[-.5,0,.5,1,1.5].includes(p9)?p9:null;
  const reason=!tee?'rating':gbe==null?(count<n?'scores':'hi'):n===9&&playHI==null?'hi':null;
  // Before April 2024 the DGV had already extended these nines under
  // different rules. Retain its archived SD only for a matching source
  // card and corroborated raw value, not an already adjusted SD.
  let historicalDgvSD=false,result=reason?null:differential(gbe,tee,playHI,pcc,pcc9);
  if(result&&n===9&&sameDGV&&day&&day<'2024-04-01'&&date(d.date)===day&&
     officialRoundCategory(r)==='qualifying'&&ownHI===index(d.handicapIndex)&&
     teeKey(d.tee)&&teeKey(c.tee)===teeKey(d.tee)){
    const sd=number(d.scoreDifferential),extended=int(number(d.handicapRecordAdjustedGross));
    const sourceNine=int(number(d.scorecardTotals?.adjustedGross));
    if(sd!=null&&extended!=null&&sourceNine!=null&&sourceNine>=9&&extended>=sourceNine+9&&extended<=300){
      const raw=(extended-2*tee.cr-(pcc9??pcc/2))*113/tee.slope;
      if(sd===round(raw)){result={raw,sd};historicalDgvSD=true;gbe=sourceNine;importedGBE=true;}
    }
  }
  return {...blanks,...result,tee,playHI,ch,gross,gbe,partial,importedGBE,netPoints,netImported,pcc,pcc9,historicalDgvSD,pccAssumed:!historicalDgvSD&&pcc9==null&&!validPcc.includes(knownPcc),
    fromHistory:!noHI&&ownHI==null&&priorHI!=null,nine:n===9,noHI,count,shots,x,reason,
    gbeReason:base?null:noHI?'par':!tee?'rating':'hi'};
}
function validate(r,priorHI=null){
  if(!date(r.date))return {reason:'date'};
  const result=scorecard(r,priorHI);
  return result.reason?{reason:result.reason}:result;
}
function keyText(v){
  return String(v??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/ß/g,'ss').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}
function teeWords(v){
  return keyText(v).replace(/\b(white|red|blue|yellow|black|green)\b/g,w=>({white:'weiss',red:'rot',blue:'blau',yellow:'gelb',black:'schwarz',green:'grun'}[w]));
}
function teeKey(v){
  return teeWords(v).replace(/\s+(garmin|herren|men|male|damen|women|female)\b/g,'').trim();
}
function teeIdentity(v){
  const words=teeWords(v).split(' ');
  const men=words.some(x=>['herren','men','male'].includes(x));
  const women=words.some(x=>['damen','women','female'].includes(x));
  return {label:words.filter(x=>!['garmin','herren','men','male','damen','women','female'].includes(x)).join(' '),
    category:men&&women?'mixed':men?'men':women?'women':''};
}
const sameList=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function comparable(a,b){
  if(a.r.dgvRound?.id&&b.r.dgvRound?.id)return a.r.dgvRound.id===b.r.dgvRound.id;
  if(a.r.garminId&&b.r.garminId)return String(a.r.garminId)===String(b.r.garminId);
  if(a.date!==b.date||!a.date||a.club!==b.club||a.n!==b.n||a.offset!==b.offset)return false;
  if(a.category&&b.category&&a.category!==b.category)return false;
  if(a.tee&&b.tee&&(a.tee.cr!==b.tee.cr||a.tee.slope!==b.tee.slope||!sameList(a.tee.pars,b.tee.pars)||!sameList(a.tee.si,b.tee.si)))return false;
  if(a.r===b.r)return true;
  if(a.t!==b.t){
    // Only widen the alias match for a positively identified pair of
    // different providers with equivalent ratings and complete hole data.
    const cross=(a.r.dgvRound?.id&&b.r.garminId)||(b.r.dgvRound?.id&&a.r.garminId);
    return Boolean(cross&&a.label&&a.label===b.label&&a.tee&&b.tee&&
      a.scores.every((x,j)=>x!=null&&x===b.scores[j])&&
      a.scores.filter(x=>typeof x==='number').length>=Math.min(a.n,7));
  }
  // Exact cross-source scorecard matches; blank and picked-up are not
  // interchangeable for calculation, but can represent the same import.
  let seen=0;
  for(let j=0;j<a.n;j++){
    const x=a.scores[j],y=b.scores[j];
    if(typeof x==='number'||typeof y==='number'){if(x!==y)return false;seen++;}
  }
  return seen>=Math.min(a.n,7);
}
function officialRoundCategory(r){
  const d=r.dgvRound;
  if(d?.handicapRelevant===false)return 'nonqualifying';
  if(d?.handicapRelevant===true||String(d?.dgvFormatCode??'').toUpperCase()==='RPR')return 'qualifying';
  return null;
}
function localRoundCategory(r){
  // An unknown DGV import can have a legacy auto-filled tournament tag.
  if(r.dgvRound)return null;
  return ['rpr','tournament'].includes(r.roundType)?'qualifying':r.roundType==='casual'?'nonqualifying':null;
}
function groupRoundCategory(group){
  const official=new Set(group.map(x=>officialRoundCategory(x.r)).filter(Boolean));
  const evidence=official.size?official:new Set(group.map(x=>localRoundCategory(x.r)).filter(Boolean));
  return evidence.size===1?[...evidence][0]:'unknown';
}
function build(archive,owner,lookup=()=>null,clubKey=keyText){
  const records=[];
  if(!owner)return {state:empty(),rejected:[],duplicates:[],rated:[],rounds:[]};
  for(const [i,parent] of archive.entries())for(const [slot,r] of [parent,...(parent?.guests||[])].entries()){
    if(!r?.c||r.ownerId!==owner||!Array.isArray(r.scores))continue;
    const {c,n,offset,scores}=parts(r),d=date(r.date),measurement=scorecard(r,d?lookup(d,r):null);
    const result=d?measurement:{...measurement,reason:'date'};
    const tee=rating(c,n,offset);
    const identity=teeIdentity(c.tee);
    records.push({...identity,r,i,slot,key:i+':'+slot,date:d,club:clubKey(c.name),t:teeKey(c.tee),tee,n,offset,scores,result});
  }
  const groups=[], buckets=new Map();
  for(const x of records){
    const keys=[JSON.stringify([x.date,x.club,x.t,x.n,x.offset])];
    if(x.tee&&x.label&&(x.r.dgvRound?.id||x.r.garminId)){
      keys.push(JSON.stringify(['alias',x.date,x.club,x.label,x.n,x.offset]));
    }
    if(x.r.dgvRound?.id)keys.push('dgv:'+x.r.dgvRound.id);
    if(x.r.garminId)keys.push('garmin:'+x.r.garminId);
    const existing=keys.flatMap(k=>buckets.get(k)||[]).find(g=>g.every(y=>comparable(y,x)));
    const g=existing||[];
    if(!existing)groups.push(g);
    g.push(x);
    for(const k of keys){
      if(!buckets.has(k))buckets.set(k,[]);
      if(!buckets.get(k).includes(g))buckets.get(k).push(g);
    }
  }
  const rejected=[],duplicates=[],rated=[];let state=empty();
  const order=(a,b)=>a.date.localeCompare(b.date)||(number(a.r.dgvRound?.roundNumber)??0)-(number(b.r.dgvRound?.roundNumber)??0)||b.i-a.i||a.slot-b.slot;
  const chosen=groups.map(g=>{
    g.sort((a,b)=>Number(!!a.result.reason)-Number(!!b.result.reason)||Number(!!b.r.dgvRound?.id)-Number(!!a.r.dgvRound?.id)||Number(a.result.pccAssumed)-Number(b.result.pccAssumed)||Number(a.result.importedGBE)-Number(b.result.importedGBE)||order(a,b));
    duplicates.push(...g.slice(1));return {...g[0],roundCategory:groupRoundCategory(g)};
  }).sort(order);
  for(const x of chosen){
    if(x.tee)rated.push(x);
    if(x.result.reason){rejected.push(x);continue;}
    state=append(state,{...x,...x.result});
  }
  return {state,rejected,duplicates,rated,rounds:chosen};
}
function handicapCategories(bundle){
  const groups={
    all:{state:bundle.state,rounds:bundle.rounds},
    qualifying:{state:empty(),rounds:[]},
    nonqualifying:{state:empty(),rounds:[]}
  };
  for(const x of bundle.rounds){
    // The personal non-qualifying view is the complement of known
    // qualifying rounds. Keep unknown source metadata unchanged.
    const group=x.roundCategory==='qualifying'?groups.qualifying:groups.nonqualifying;
    group.rounds.push(x);
    if(!x.result.reason)group.state=append(group.state,{...x,...x.result});
  }
  return groups;
}
// Read-only view of deduplicated personal archive results; result.sd is pre-ESR.
function rankedDifferentials(bundle){
  const sorted=bundle.rounds.filter(x=>!x.result.reason&&Number.isFinite(x.result.sd))
    .sort((a,b)=>a.result.sd-b.result.sd||b.date.localeCompare(a.date)||a.i-b.i||a.slot-b.slot);
  let rank=0;
  return sorted.map((entry,i)=>{
    if(!i||entry.result.sd!==sorted[i-1].result.sd)rank=i+1;
    return {entry,rank};
  });
}
function simulate(state,tee,gbe,playHI,onDate,history=false){
  const ch=courseHandicap(playHI,tee);
  if(playHI==null||!Number.isInteger(gbe)||gbe<tee.holes||gbe>sum(ceilings(tee,ch)))return null;
  const d=differential(gbe,tee,playHI);
  return {...append(state,{...d,playHI,date:onDate,key:'sim:'+state.count,sim:true},history),sd:d.sd,ch};
}
function threshold(state,tee,playHI,onDate,accept){
  if(playHI==null)return null;
  const max=sum(ceilings(tee,courseHandicap(playHI,tee)));
  for(let score=max;score>=tee.holes;score--){
    const result=simulate(state,tee,score,playHI,onDate);
    if(result&&accept(result.hi))return score;
  }
  return null;
}
return {number,index,date,round,score,holeLayout,rating,courseHandicap,strokes,ceilings,expectedNine,differential,planCard,stablefordRange,adjustedFromPoints,olderTable,capIndex,empty,append,parts,scorecard,validate,build,handicapCategories,rankedDifferentials,simulate,threshold,sum,teeKey};
});
