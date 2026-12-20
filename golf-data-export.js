(function(root,make){const api=make(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.GolfDataExport=api;})(globalThis,function(root){
'use strict';
const defs={
 scorecards:['Scorekarten je Bahn','Scorecards by hole'],
 courses:['Golfplätze und Abschläge','Courses and tees'],
 handicap:['Handicap und Score Differential','Handicap and Score Differential'],
 visits:['Golfplatzbesuche','Course visits'],
 architects:['Golfplatzarchitekten','Golf course architects'],
 missions:['Golfmissionen','Golf missions'],
 achievements:['Golferfolge','Golf achievements'],
 clubs:['Schläger und Schlagweiten','Clubs and shot distances'],
 shotStats:['Schlagstatistik','Shot statistics'],
 survey:['Eigene GPS-Vermessungen (mit Koordinaten)','My GPS surveys (with coordinates)']
};
const keys=Object.freeze(Object.keys(defs));
const arr=v=>Array.isArray(v)?v:[];
const entries=v=>v&&typeof v==='object'&&!Array.isArray(v)?Object.entries(v):[];
const value=v=>typeof v==='string'?v:typeof v==='boolean'||Number.isFinite(v)?v:null;
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};
function num(v){
 if(typeof v!=='number'&&!(typeof v==='string'&&/^-?\d+(?:\.\d+)?$/.test(v)))return null;
 const n=Number(v);return Number.isFinite(n)?n:null;
}
function score(v){const n=num(v);return Number.isInteger(n)&&n>0&&n<=99?n:v==='X'?'X':null;}
function holePar(v){const n=num(v);return Number.isInteger(n)&&n>=3&&n<=6?n:null;}
const strings=v=>typeof v==='string'&&v.trim()?v:null;
const ownRounds=d=>d.profile?.id?arr(d.archive).flatMap(r=>[r,...arr(r?.guests)]).filter(r=>r?.ownerId===d.profile.id&&r.c&&Array.isArray(r.scores)):[];
const ownLife=d=>d.profile?.id?arr(d.life).filter(v=>v?.ownerId===d.profile.id):[];
const entryDay=v=>root.GolfbagWHS?.date(v)||formatDay(v);
function formatDay(v){
 const a=typeof v==='string'&&/^(\d\d)\.(\d\d)\.(\d{4})$/.exec(v);
 return a?[a[3],a[2],a[1]].join('-'):typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)?v:null;
}
const dateOf=v=>v.travelWhen?.value||entryDay(v.date);
const courseName=c=>strings(c?.name||c?.club);
const country=c=>strings(c?.country);
const source=c=>c?.openGC?.attribution?.license==='ODbL-1.0'?
 ['OpenGC / ODbL 1.0 / https://www.opengc.net/courses',strings(c.openGC.attribution.label)].filter(Boolean).join(' · '):null;
function sanitizeRounds(d){
 return ownRounds(d).map(r=>{
  // A profile-owned round may be a child of a friend's flight. Copy that
  // single owned row only; a flight's guest roster is never included.
  const {guests,guestId,...own}=r;
  return own;
 });
}
function gpsRecords(g){
 return Object.fromEntries(entries(g?.records).flatMap(([k,v])=>{
  const personal=Object.fromEntries(['manual','survey','hazards'].filter(f=>entries(v?.[f]).length).map(f=>[f,v[f]]));
  return Object.keys(personal).length?[[k,personal]]:[];
 }));
}
function slotRows(r,whs){
 whs=whs||root.GolfbagWHS?.parts(r);
 if(whs&&Array.isArray(whs.scores)&&Number.isInteger(whs.offset))return whs.scores.map((v,h)=>{
  const i=h+whs.offset;
  const statIndex=r.scores.length===9?h:i;
  const metaIndex=arr(r.c?.pars).length===9?h:i;
  return {value:v,hole:i+1,metaIndex,statIndex};
 });
 return arr(r.scores).slice(0,18).map((v,i)=>({value:v,hole:i+1,metaIndex:i,statIndex:i}));
}
function gather(d,{getWHS,roster,gps,scorecard,netScore,dreams}={}){
 const rs=ownRounds(d),life=ownLife(d),visits=life.filter(v=>v.kind==='visit'),historical=life.filter(v=>v.kind&&v.kind!=='visit');
 const personal=obj(obj(d.golfPersonalV1)[d.profile?.id]),courses=arr(d.courses),clubs=arr(personal.clubs),missions=arr(personal.missions);
 const whs=getWHS?.()||{},whsMap=new Map([...arr(whs.rounds),...arr(whs.duplicates)].map(x=>[x.r,x]));
 const withRound=fn=>rs.flatMap((r,j)=>fn(r,'R'+(j+1),whsMap.get(r)));
 const scores=withRound((r,id,w)=>{
  const rr=w?.result||scorecard?.(r)||{},W=root.GolfbagWHS;
  const n=w?.n||rr.n,ph=num(r.ph),tee=w?.tee||rr.tee;
  const stableford=tee?.si&&W&&Number.isInteger(ph)&&Math.abs(ph)<=100?
    W.planCard(tee,ph,w?.scores||rr.scores).rows:null;
  return slotRows(r,w).map((h,k)=>{
   const c=r.c,p=holePar(c.pars?.[h.metaIndex]);
   return [id,entryDay(r.date),courseName(c),country(c),strings(c.tee),strings(r.roundType),h.hole,p,num(c.idx?.[h.metaIndex]),score(h.value),
    num(stableford?.[k]?.pts??(n===18?netScore?.(r,h.statIndex):null)),num(r.hcp),num(r.ph),num(c.cr),num(c.slope),num(rr.gbe),num(rr.sd),Number.isFinite(rr.sd)&&rr.pccAssumed===true||null,source(c)];
  });
 });
 const courseRows=courses.flatMap((c,i)=>{
  const holes=arr(c.pars).length||arr(c.idx).length;
  return Array.from({length:Math.min(18,Math.max(1,holes))},(_,j)=>[
   'C'+(i+1),courseName(c),strings(c.location||c.city),country(c),strings(c.architect),strings(c.tee),
   num(c.holeCount)||holes||null,holes?j+1:null,holePar(c.pars?.[j]),num(c.idx?.[j]),num(c.cr),num(c.slope),num(c.meters?.[j]),num(c.yards?.[j]),source(c)
  ]);
 });
 const handicapRows=[
  ...arr(whs.official).map(x=>[entryDay(x.date),'official_dgv',num(x.hi),null,null,null]),
  ...arr(whs.manual).map(x=>[entryDay(x.date),'manual_index',num(x.hi),null,null,null]),
  ...arr(whs.state?.history).map(x=>[entryDay(x.date),'golfbag_index',num(x.hi),null,null,null]),
  ...arr(whs.rounds).filter(x=>!x.result?.reason&&Number.isFinite(x.result?.sd)).map(x=>[entryDay(x.date),'round_sd',null,x.result.sd,courseName(x.r?.c),strings(x.r?.c?.tee)])
 ].sort((a,b)=>String(a[0]||'').localeCompare(String(b[0]||'')));
 const places=[...(roster?.allCourses?.values()||[])];
 const architectRows=places.length?places.flatMap(p=>[...(p.architects?.values?.()||[])].map(a=>[strings(a),strings(p.name),strings(p.location),country(p)])):
  [...new Map([...courses,...rs.map(r=>r.c),...life].filter(c=>strings(c.architect)&&courseName(c)).map(c=>{
   const row=[c.architect,courseName(c),strings(c.location||c.city),country(c)];return [JSON.stringify(row),row];
  })).values()];
 const rowKey=(d,c,n,h,k)=>JSON.stringify([d,String(c||'').trim().toLowerCase(),String(n||'').trim().toLowerCase(),h,String(k||'').toLowerCase()]);
 const seen=new Set();
 const automatic=withRound((r,id,w)=>slotRows(r,w).flatMap(h=>{
  const gross=score(h.value),p=holePar(r.c.pars?.[h.metaIndex]);
  if(typeof gross!=='number'||!p)return [];
  const delta=gross-p;
  const kind=({0:'Par','-1':'Birdie','-2':'Eagle','-3':'Albatross','-4':'Condor'})[delta];
  const mark=({0:8,'-1':5,'-2':6,'-3':7})[delta];
  const kinds=[];
  if(kind&&!arr(r.excludedAchievements).includes(h.statIndex+':'+mark))kinds.push(kind);
  if(gross===1&&!arr(r.excludedAchievements).includes(h.statIndex+':4'))kinds.push('Hole-in-One');
  return kinds.map(k=>{
   const c=r.c,d=entryDay(r.date),n=courseName(c),l=country(c);
   seen.add(rowKey(d,n,l,h.hole,k));return [d,n,l,h.hole,k,'scorecard',id,gross,p];
  });
 }));
 const progressState={whs,roster,dreams:dreams||[],countryKey:p=>root.GolfbagTravelStats?.courseCountryLabel(p,root.GolfTravelMaps)?.id};
 function missionProgress(m){try{return root.GolfMissions?.progress(m,progressState)||{};}catch{return {};}}
 const surveys=gpsRecords(gps),surveyRows=[];
 function addPoint(k,h,slot,s,n,p,source,acc,at){
  if(Array.isArray(p)&&p.length===2&&p.every(Number.isFinite))surveyRows.push([k,num(h),slot,s,n,p[0],p[1],source,num(acc),strings(at)]);
 }
 for(const [k,r] of entries(surveys)){
  for(const [h,m] of entries(r.manual))for(const [field,p] of entries(m))addPoint(k,h,field,null,null,p,'manual');
  for(const [h,m] of entries(r.survey))for(const [field,o] of entries(m))addPoint(k,h,field,null,null,o.point,o.source,o.accuracy,o.at);
  for(const [h,l] of entries(r.hazards))for(const a of arr(l))arr(a.observations).forEach((o,i)=>addPoint(k,h,a.type+':'+a.id,a.shape,i+1,o.point,o.source,o.accuracy,o.at));
 }
 const table=(id,title,headers,rows)=>({id,title,headers:headers.split(' '),rows});
 return {
  scorecards:[table('scorecards','Scorecards','round_id date course country tee round_type hole par stroke_index gross_strokes stableford_net playing_day_index playing_handicap course_rating slope adjusted_gross_round score_differential_round pcc_assumed_zero course_source',scores)],
  courses:[table('courses','Courses and tees','tee_id course city country architect tee course_hole_count hole par stroke_index course_rating slope length_m length_yd source',courseRows)],
  handicap:[table('handicap','Handicap history','date type handicap_index score_differential course tee',handicapRows)],
  visits:[table('visits','Visits','date date_precision course city country region continent',visits.map(v=>[dateOf(v),strings(v.travelWhen?.precision||v.travelWhen?.kind),courseName(v),strings(v.city),country(v),strings(v.region||v.state),strings(v.continent)]))],
  architects:[table('architects','Architects','architect course city country',architectRows)],
  missions:[table('missions','Missions','mission title created goal recorded_progress computed_progress computed_goal completed completed_date course_layout',missions.map(m=>{
   const p=missionProgress(m);return [strings(m.kind),strings(m.title),entryDay(m.created),num(m.target),num(m.manual),num(p.value),num(p.goal),value(p.completed),entryDay(p.completedDate||m.completed),strings(m.layoutName)];
  }))],
  achievements:[table('achievements','Achievements','date course country hole achievement source round_id gross_strokes par',[
    ...automatic,...historical.filter(v=>!seen.has(rowKey(entryDay(v.date),courseName(v),country(v),num(v.hole),v.kind))).map(v=>[entryDay(v.date),courseName(v),country(v),num(v.hole),strings(v.kind),'manual_history',null,null,null])
  ])],
  clubs:[
   table('clubs','Clubs','club_id type manufacturer model loft_degrees reference_distance_m',clubs.map((c,i)=>['K'+(i+1),strings(c.type),strings(c.brand),strings(c.model),num(c.loft),num(c.reference)])),
   table('club_distances','Club distances','club_id date_utc source distance_m start_accuracy_m end_accuracy_m',clubs.flatMap((c,i)=>arr(c.shots).map(s=>['K'+(i+1),Number.isFinite(s.time)&&Math.abs(s.time)<=8.64e15?new Date(s.time).toISOString():null,strings(s.source),num(s.meters),num(s.startAccuracy),num(s.endAccuracy)])))
  ],
  shotStats:[table('shot_stats','Shot tracking','round_id date course tee hole fairway gir putts bunker_shots penalty_strokes up_and_down sand_save',withRound((r,id,w)=>slotRows(r,w).flatMap(h=>{
   const v=r.shotStatsV1?.[h.statIndex];
   return v&&Object.keys(v).length?[[id,entryDay(r.date),courseName(r.c),strings(r.c.tee),h.hole,strings(v.fairway),value(v.gir),num(v.putts),num(v.bunker),num(v.penalty),value(v.upDown),value(v.sandSave)]]:[];
  })))],
  survey:[table('gps_surveys','My survey observations','course_key hole observation shape sequence latitude longitude source accuracy_m recorded_at',surveyRows)]
 };
}
function anonymous(d){
 const rs=ownRounds(d),life=ownLife(d);
 const bands=[0,0,0,0,0];
 for(const r of rs){
  // A pickup or a truly incomplete round is not an eighteen-hole gross score.
  const raw=arr(r.scores);
  if(raw.length!==18||!raw.every(x=>typeof score(x)==='number'))continue;
  const gross=raw.reduce((n,x)=>n+score(x),0);
  bands[gross<80?0:gross<90?1:gross<100?2:gross<110?3:4]++;
 }
 // Privacy boundary: construct from fixed keys and numbers only. No copying,
 // replacing or hashing of free text, IDs, dates, countries, images or GPS.
 return {format:'golfbag-anonymized-summary-v1',my_rounds:rs.length,visits_without_scorecard:life.filter(v=>v.kind==='visit').length,
  gross_18_hole_bands:{under_80:bands[0],from_80_to_89:bands[1],from_90_to_99:bands[2],from_100_to_109:bands[3],at_least_110:bands[4]}};
}
function selective(d,selection,gps,tables){
 const owner=d.profile?.id,p=obj(obj(d.golfPersonalV1)[owner]),out={format:'golfbag-selective-v1',data:{}};
 const own=sanitizeRounds(d);
 for(const k of keys){
  if(!selection.includes(k))continue;
  if(k==='scorecards')out.data.scorecards=own.map(({shotStatsV1,...r})=>r);
  else if(k==='courses')out.data.courses=arr(d.courses);
  else if(k==='visits')out.data.visits=ownLife(d).filter(x=>x.kind==='visit');
  else if(k==='missions')out.data.missions=arr(p.missions);
  else if(k==='clubs')out.data.clubs=arr(p.clubs);
  else if(k==='handicap')out.data.handicap={
    personalHistory:arr(d.profile?.hcpHistory),
    officialHistory:owner?arr(d.dgvHistory).filter(x=>x.ownerId===owner):[],
    exchangeHistory:owner?arr(d.dgvExchangeHistory).filter(x=>x.ownerId===owner):[],
    current:owner&&d.dgvCurrentIndex?.ownerId===owner?d.dgvCurrentIndex:null,
    calculated:tables?.handicap
  };
  else if(k==='survey')out.data.survey={version:1,unit:gps?.unit==='yd'?'yd':'m',records:gpsRecords(gps)};
  else if(k==='achievements')out.data.achievements={historical:ownLife(d).filter(x=>x.kind&&x.kind!=='visit'),calculated:tables?.achievements};
  else out.data[k]=tables?.[k]||[];
 }
 return out;
}
return Object.freeze({keys,defs,ownRounds,ownLife,gather,anonymous,selective,gpsRecords});
});
