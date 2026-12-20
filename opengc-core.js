/* OpenGC catalog: data ODbL 1.0; application logic separate. */
(function(root){
'use strict';
const schema='golfbag-opengc-v1', license='https://opendatacommons.org/licenses/odbl/1-0/';
const norm=v=>String(v??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/ß/g,'ss').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const validPoint=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=90&&Math.abs(p[1])<=180&&(p[0]!==0||p[1]!==0);
const coord=o=>o&&Number.isFinite(o.latitude)&&Number.isFinite(o.longitude)&&Math.abs(o.latitude)<=90&&Math.abs(o.longitude)<=180&&(o.latitude!==0||o.longitude!==0);
const ratingOK=(r,n=18)=>Number.isFinite(r.rating)&&r.rating>=(n===9?20:50)&&r.rating<=(n===9?49.9:90)&&Number.isInteger(r.slope)&&r.slope>=55&&r.slope<=155&&!(r.slope===113&&(r.rating===71||r.rating===35));
const holeOK=(holes,n)=> [9,18].includes(n)&&holes.length===n&&holes.every((h,i)=>h.number===i+1&&Number.isInteger(h.par)&&h.par>=3&&h.par<=6)&&new Set(holes.map(h=>h.handicapIndex)).size===n&&holes.every(h=>Number.isInteger(h.handicapIndex)&&h.handicapIndex>=1&&h.handicapIndex<=18);
function build(raw){
 if(!raw||!Array.isArray(raw.data)||raw.total!==raw.data.length||raw.offset!==0||raw.nextOffset!=null||!raw.license?.notice||!raw.exported_at)throw Error('Kein vollständiger OpenGC-Export');
 const credits=[], creditMap=new Map(), courses=[], ids=new Set(), groups=new Map();
 for(const c of raw.data){
  if(typeof c.id!=='string'||ids.has(c.id)||!c.attribution?.label||c.attribution.license!=='ODbL-1.0'||typeof c.name!=='string'||typeof c.country!=='string')throw Error('Ungültige ID oder Quellenangabe');
  ids.add(c.id);
  const credit=JSON.stringify(c.attribution); if(!creditMap.has(credit)){creditMap.set(credit,credits.length);credits.push(c.attribution);}
  const tees=[];
  for(const t of c.scorecardCurrent?.tees||[]){
   const h=[...(t.holes||[])].sort((a,b)=>a.number-b.number);
   const ratings=Array.isArray(t.ratings)&&t.ratings.length?t.ratings:(t.audience?[t]:[]);
   const variants=ratings.map(r=>({audience:r.audience,cr:r.rating,slope:r.slope,frontNine:r.frontNine,backNine:r.backNine,eligible:holeOK(h,c.holes)&&norm(t.name)!=='course layout'&&['men','ladies'].includes(r.audience)&&ratingOK(r,c.holes)}));
   tees.push({id:t.id,name:t.name,color:t.color,units:t.units||null,cr:t.rating,slope:t.slope,pars:h.map(v=>v.par),idx:h.map(v=>v.handicapIndex),numbers:h.map(v=>v.number),lengths:h.map(v=>v.yardage??null),variants});
  }
  const row={id:c.id,clubId:c.clubId,name:c.name,club:c.clubName,country:c.country,city:c.city,holes:c.holes,verification:c.verificationLevel,completeness:c.completenessScore,updatedAt:c.updatedAt,validFrom:c.scorecardCurrent?.validFrom,lastVerifiedAt:c.scorecardCurrent?.lastVerifiedAt,coords:coord(c)?[c.latitude,c.longitude]:null,credit:creditMap.get(credit),tees};
  const key=norm(c.country)+'|'+norm(c.name);groups.set(key,(groups.get(key)||0)+1);courses.push(row);
 }
 for(const c of courses)c.sameName=groups.get(norm(c.country)+'|'+norm(c.name))>1;
 return {schema,exportedAt:raw.exported_at,license:raw.license,credits,courses};
}
const validate=db=>db?.schema===schema&&typeof db.exportedAt==='string'&&Number.isFinite(Date.parse(db.exportedAt))&&Array.isArray(db.courses)&&db.courses.length>0&&Array.isArray(db.credits)&&db.license?.notice&&new Set(db.courses.map(c=>c.id)).size===db.courses.length&&db.courses.every(c=>typeof c.id==='string'&&typeof c.name==='string'&&typeof c.country==='string'&&Array.isArray(c.tees)&&typeof db.credits[c.credit]?.label==='string'&&db.credits[c.credit].license==='ODbL-1.0'&&c.tees.every(t=>t&&Array.isArray(t.pars)&&Array.isArray(t.idx)&&Array.isArray(t.numbers)&&Array.isArray(t.lengths)&&Array.isArray(t.variants)&&t.variants.every(v=>v&&typeof v==='object')));
function prepare(db,aliases={}){
 if(!validate(db))throw Error('Ungültiger Golfbag-Katalog');
 return db.courses.map(c=>({c,key:norm([c.name,c.club,c.city,c.country,aliases[c.country]].join(' ')),eligible:c.tees.some(t=>t.variants.some(v=>validateShape(c,t,v)))}));
}
function search(index,{query='',country='',rated=false,offset=0,limit=30}={}){
 const tokens=norm(query).split(' ').filter(Boolean);
 let total=0;const rows=[];const end=offset+Math.max(1,Math.min(100,limit));
 for(const {c,key,eligible} of index){
  if((country&&c.country!==country)||(rated&&!eligible)||!tokens.every(t=>key.includes(t)))continue;
  if(total>=offset&&total<end)rows.push(c);
  total++;
 }
 return {total,rows};
}
function validNineRating(v){return v&&ratingOK({rating:v.rating,slope:v.slope},9)?{rating:v.rating,slope:v.slope}:null;}
const candidate=(db,c,t,v)=>{
 // Never trust a persisted eligibility flag alone.
 if(!validateShape(c,t,v))throw Error('Nicht für WHS-Übernahme geeignet');
 const credit=db.credits[c.credit];if(credit?.license!=='ODbL-1.0'||!credit.label)throw Error('Missing license');
 const tee=String(t.name).trim()+' – '+(v.audience==='men'?'Herren':'Damen');
 return {name:String(c.name).trim(),country:c.country,location:c.city||'',tee,holeCount:c.holes,...(c.holes===18?{frontNine:validNineRating(v.frontNine),backNine:validNineRating(v.backNine)}:{}),cr:v.cr,slope:v.slope,pars:[...t.pars],idx:[...t.idx],...(t.units==='yards'&&t.lengths.length===c.holes&&t.lengths.every(n=>Number.isFinite(n)&&n>0)?{yards:[...t.lengths]}:t.units==='meters'&&t.lengths.length===c.holes&&t.lengths.every(n=>Number.isFinite(n)&&n>0)?{yards:t.lengths.map(n=>Math.round(n/0.9144))}:{}),openGC:{id:c.id,teeId:t.id,audience:v.audience,exportedAt:db.exportedAt,attribution:db.credits[c.credit],license}};
};
function validateShape(c,t,v){return [9,18].includes(c.holes)&&typeof c.name==='string'&&c.name.trim()&&typeof t.name==='string'&&!!norm(t.name)&&norm(t.name)!=='course layout'&&['men','ladies'].includes(v.audience)&&ratingOK({rating:v.cr,slope:v.slope},c.holes)&&Array.isArray(t.pars)&&Array.isArray(t.idx)&&Array.isArray(t.numbers)&&holeOK(t.numbers.map((n,i)=>({number:n,par:t.pars[i],handicapIndex:t.idx[i]})),c.holes)&&t.pars.length===c.holes&&t.idx.length===c.holes;}
const comparable=n=>norm(n).replace(/\b(golfclub|golf club|golf course|golf resort|country club|golf|club|course|resort|e v)\b/g,' ').replace(/\s+/g,' ').trim();
function conflicts(existing,deleted,candidate,club){
 const keys=[candidate.name,club].map(comparable).filter(Boolean);
 const near=n=>{const k=comparable(n);return k&&keys.some(x=>x===k||(k.length>=5&&x.length>=5&&(x.startsWith(k+' ')||k.startsWith(x+' '))));};
 return existing.some(c=>{if(c.openGC?.id===candidate.openGC.id){return norm(c.tee)===norm(candidate.tee)||norm(c.name)!==norm(candidate.name);}return near(c.name);})||deleted.some(s=>{try{return near(JSON.parse(s)[0]);}catch{return false;}});
}
function plan(db,c,selections,existing,deleted){
 if(!selections.length)throw Error('no-selection');
 const proposed=[], conflictsFound=[];
 for(const [t,v] of selections){
  const entry=candidate(db,c,t,v);
  if(conflicts([...existing,...proposed],deleted,entry,c.club))conflictsFound.push(entry.tee);
  else proposed.push(entry);
 }
 return {proposed,conflicts:conflictsFound};
}
const api={validPoint,validateShape,comparable,plan,schema,license,norm,build,validate,prepare,search,candidate,conflicts};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.GolfbagOpenGC=api;
})(globalThis);
