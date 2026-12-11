(function(root,factory){
  const engine=factory();
  if(typeof module==='object'&&module.exports) module.exports=engine;
  else root.GolfbagGPS=engine;
})(globalThis,function(){
  'use strict';
  const fields=['front','middle','back','tee','bunker','water'];
  const rad=Math.PI/180;
  const point=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=90&&Math.abs(p[1])<=180;
  function meters(a,b){
    if(!point(a)||!point(b))return null;
    const s=Math.sin((b[0]-a[0])*rad/2)**2+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin((b[1]-a[1])*rad/2)**2;
    return 12742017.6*Math.asin(Math.sqrt(Math.max(0,Math.min(1,s))));
  }
  function convert(v,u){return v==null?null:Math.round(v/(u==='yd'?0.9144:1));}
  function distances(pos,targets,unit='m'){
    return Object.fromEntries(fields.slice(0,3).map(k=>[k,convert(meters(pos,targets?.[k]),unit)]));
  }
  const normalized=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const isEstancia=c=>/^la estancia(?: golf(?: (?:resort|club|country club|and country club))?)?$/.test(normalized(c?.name))
    && /^(?:|do|dom|dominikanische republik|dominican republic|republica dominicana)$/.test(normalized(c?.country));
  const leipzigPars=[4,4,5,4,3,4,4,3,5,3,5,4,4,4,3,4,4,5];
  const leipzigSI=[9,13,1,3,15,5,11,17,7,16,2,18,12,10,14,6,8,4];
  const leipzigCourse=Object.freeze({name:'GolfPark Leipzig',country:'DE',pars:Object.freeze(leipzigPars),idx:Object.freeze(leipzigSI)});
  function isLeipzig(c) {
    if(!/^golf ?park leipzig(?: (?:championship(?: course)?|meisterschaftsplatz))?$/.test(normalized(c?.name)) ||
       !/^(?:|de|deu|deutschland|germany)$/.test(normalized(c?.country)))return false;
    const p=c.pars, si=c.idx;
    if(!Array.isArray(p)||![9,18].includes(p.length))return false;
    // Read only the stored layout. The separate short course has six holes.
    if(p.length===18&&p.every((x,i)=>x===leipzigPars[i]))
      return !Array.isArray(si)||si.length!==18||si.every((x,i)=>x==null||x===leipzigSI[i]);
    if(p.length===18&&p.slice(9).some(x=>x!=null&&x!==''))return false;
    return [0,9].some(offset=>p.slice(0,9).every((x,i)=>x===leipzigPars[i+offset]));
  }
  const legacyKey=(c,canonical)=>'course:'+normalized(canonical||c?.name)+':'+normalized(c?.country)+':'+normalized(c?.location||c?.city)+':'+(c?.pars||[]).join(',');
  const key=(c,canonical)=>isEstancia(c)?'la-estancia-do':isLeipzig(c)?'golfpark-leipzig':isGuava(c)?'guavaberry-do':legacyKey(c,canonical);
  function catalogMatch(c,catalog){
    const n=normalized(c?.name), country=normalized(c?.country);
    let pars=c?.pars;
    if(Array.isArray(pars)&&pars.length===18&&pars.slice(9).every(x=>x==null||x===''))pars=pars.slice(0,9);
    if(!Array.isArray(pars)||![9,18].includes(pars.length)||!pars.every(Number.isInteger))return null;
    const hits=catalog.filter(e=>[e.name,...(e.aliases||[])].some(a=>normalized(a)===n)
      &&[e.country,...(e.countryAliases||[])].some(a=>normalized(a)===country)
      &&Array.isArray(e.pars)&&e.pars.length===pars.length&&pars.every((p,i)=>p===e.pars[i]));
    return hits.length===1?hits[0].key:null;
  }
  function validateBackup(x){
    if(x?.version!==1||!x.records||typeof x.records!=='object'||Array.isArray(x.records)
      ||Object.keys(x.records).length>2000||!['m','yd'].includes(x.unit))throw Error('Invalid GPS backup');
    const entries=Object.entries(x.records).map(([key,v])=>{
      if(key.length>400||!/^[a-z0-9][a-z0-9 :,.-]*$/.test(key)||['constructor','prototype'].includes(key)
        ||!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!['map','manual','label','survey'].includes(k)))throw Error('Invalid GPS entry');
      if(v.survey!==undefined&&!validSurvey(v.survey))throw Error('Invalid GPS survey');
      if(v.label!==undefined&&(typeof v.label!=='string'||v.label.length>130||!/^osm-(?:way|relation)-[1-9]\d{0,15}$/.test(key)))throw Error('Invalid GPS label');
      if(v.map!==undefined&&!pack(v.map,key))throw Error('Invalid GPS map');
      if(v.manual!==undefined&&(!v.manual||typeof v.manual!=='object'||Array.isArray(v.manual)
        ||!Object.entries(v.manual).every(([n,h])=>/^(?:[1-9]|1[0-8])$/.test(n)&&h&&typeof h==='object'&&!Array.isArray(h)
          &&Object.entries(h).every(([k,v])=>fields.includes(k)&&point(v)))))throw Error('Invalid GPS targets');
      return [key,v];
    });
    return {version:1,unit:x.unit,records:Object.fromEntries(entries)};
  }
  function capture(position,now=Date.now()){
    const c=position?.coords, p=[c?.latitude,c?.longitude], time=position?.timestamp;
    return point(p)&&Number.isFinite(c.accuracy)&&c.accuracy>=0&&Number.isFinite(time)&&time>=now-30000&&time<=now+5000?
      {point:p,accuracy:c.accuracy,time}:null;
  }
  function shotFix(position,requestedAt,now=Date.now()){
    const fix=capture(position,now);
    if(!fix||!Number.isFinite(requestedAt)||fix.time<Math.max(requestedAt-1500,now-5000))
      return {error:'stale'};
    if(fix.accuracy>20)return {error:'coarse'};
    return {fix};
  }
  function shotDistance(start,end){
    if(!start||!end||!Number.isFinite(start.time)||!Number.isFinite(end.time)||end.time<=start.time||
       ![start.accuracy,end.accuracy].every(n=>Number.isFinite(n)&&n>=0&&n<=20))return null;
    const distance=meters(start.point,end.point);
    return distance===null?null:{distance,startAccuracy:start.accuracy,endAccuracy:end.accuracy};
  }
  function validPath(p,n){return Array.isArray(p)&&p.length>=n&&p.length<4000&&p.every(point);}
  function pack(p,match){
    if(p?.schema!==1||p.key!==match||p.attribution!=='© OpenStreetMap contributors'||!['https://www.openstreetmap.org/copyright','https://opendatacommons.org/licenses/odbl/1-0/'].includes(p.license)||
       typeof p.source!=='string'||!/^https:\/\/www\.openstreetmap\.org\/(?:way|relation)\/\d+$/.test(p.source)||
       !Array.isArray(p.areas)||p.areas.length>24||!p.areas.every(a=>validPath(a,4))||!p.holes||Array.isArray(p.holes)||typeof p.holes!=='object')return false;
    if(/^osm-(?:way|relation)-/.test(match)){
      const source=/^osm-(way|relation)-([1-9]\d{0,15})$/.exec(match);
      if(!source||p.osm!==true||p.source!=='https://www.openstreetmap.org/'+source[1]+'/'+source[2]||
         typeof p.name!=='string'||!p.name.trim()||p.name.length>130||
         p.osmSummary?.expected!=null&&(!Number.isInteger(p.osmSummary.expected)||p.osmSummary.expected<1||p.osmSummary.expected>18))return false;
    }
    return Object.entries(p.holes).every(([n,h])=>/^(?:[1-9]|1[0-8])$/.test(n)&&h&&
      fields.every(k=>h[k]===undefined||point(h[k]))&&
      (h.line===undefined||validPath(h.line,2))&&
      ['greens','tees','fairways','bunkers','waters'].every(k=>h[k]===undefined||
        (Array.isArray(h[k])&&h[k].length<=40&&h[k].every(v=>validPath(v,4)))));
  }
  const wrapLon=x=>((x+540)%360)-180;
  const deltaLon=(a,b)=>wrapLon(a-b);
  const mix=(a,b,t)=>t===0?a.slice():t===1?b.slice():[a[0]+(b[0]-a[0])*t,wrapLon(a[1]+deltaLon(b[1],a[1])*t)];
  function route(line){
    if(!validPath(line,2))return null;
    let length=0;
    const segments=[];
    for(let i=1;i<line.length;i++){
      const d=meters(line[i-1],line[i]);
      if(d){segments.push({a:line[i-1],b:line[i],start:length,length:d});length+=d;}
    }
    return length?{segments,length}:null;
  }
  function along(track,fraction){
    if(!track||!Number.isFinite(fraction))return null;
    const distance=Math.max(0,Math.min(1,fraction))*track.length;
    const s=track.segments.find(s=>distance<=s.start+s.length)||track.segments.at(-1);
    return mix(s.a,s.b,Math.max(0,Math.min(1,(distance-s.start)/s.length)));
  }
  function segmentTo(pos,a,b){
    const lonScale=Math.cos(pos[0]*rad);
    const x=deltaLon(a[1],pos[1])*lonScale,y=a[0]-pos[0];
    const dx=deltaLon(b[1],a[1])*lonScale,dy=b[0]-a[0];
    const d=dx*dx+dy*dy;
    const t=d?Math.max(0,Math.min(1,-(x*dx+y*dy)/d)):0;
    return {t,distance:meters(pos,mix(a,b,t))};
  }
  function progress(track,pos){
    if(!track||!point(pos))return 0;
    let best=Infinity,result=0;
    for(const s of track.segments){
      const hit=segmentTo(pos,s.a,s.b);
      if(hit.distance<best){best=hit.distance;result=(s.start+s.length*hit.t)/track.length;}
    }
    return result;
  }
  function polygonDistance(pos,polygon){
    if(!point(pos)||!validPath(polygon,4))return null;
    let inside=false,best=Infinity;
    for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
      const a=polygon[j],b=polygon[i];
      const ax=deltaLon(a[1],pos[1]),bx=deltaLon(b[1],pos[1]),ay=a[0]-pos[0],by=b[0]-pos[0];
      if((ay>0)!==(by>0)&&ax+(bx-ax)*(-ay)/(by-ay)>0)inside=!inside;
      best=Math.min(best,segmentTo(pos,a,b).distance);
    }
    return inside?0:best;
  }
  function teePosition(h){
    if(point(h?.tee))return h.tee.slice();
    const start=h?.line?.[0];
    // A routing start is a tee only when it falls inside a mapped tee polygon.
    return point(start)&&h.tees?.some(p=>polygonDistance(start,p)===0)?start.slice():null;
  }
  const greenVariants=['main','left','right','alternate'];
  const teeColors=['white','yellow','red','blue','black','green','gold','silver','orange','purple'];
  const greenFields=['front','middle','back'];
  const surveySlots=[
    ...greenVariants.flatMap(k=>greenFields.map(f=>'green:'+k+':'+f)),
    ...teeColors.map(k=>'tee:'+k),
    ...['bunker','water'].flatMap(k=>Array.from({length:12},(_,i)=>k+':'+(i+1)))
  ];
  const ownObject=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
  function surveyObservation(x){
    return ownObject(x)&&Object.keys(x).every(k=>['point','source','accuracy','at'].includes(k))&&point(x.point)&&
      (x.source==='gps'?Number.isFinite(x.accuracy)&&x.accuracy>=0&&x.accuracy<=20:x.source==='manual'&&x.accuracy===null)&&
      typeof x.at==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(x.at)&&Number.isFinite(Date.parse(x.at));
  }
  function validSurvey(x){
    return ownObject(x)&&Object.keys(x).length<=18&&Object.entries(x).every(([h,slots])=>
      /^(?:[1-9]|1[0-8])$/.test(h)&&ownObject(slots)&&Object.keys(slots).length<=surveySlots.length&&
      Object.entries(slots).every(([slot,obs])=>surveySlots.includes(slot)&&surveyObservation(obs)));
  }
  function surveyUpdate(record,n,slot,observation){
    if(!/^(?:[1-9]|1[0-8])$/.test(String(n))||!surveySlots.includes(slot)||
       (observation!==null&&!surveyObservation(observation)))throw Error('Invalid GPS observation');
    const survey={...record.survey}, row={...survey[n]};
    if(observation===null)delete row[slot];
    else row[slot]={...observation,point:observation.point.slice()};
    if(Object.keys(row).length)survey[n]=row;else delete survey[n];
    return {...record,survey};
  }
  function surveyOptions(record,n){
    const row=record?.survey?.[n]||{};
    return {greens:greenVariants.filter(k=>greenFields.some(f=>row['green:'+k+':'+f])),
      tees:teeColors.filter(k=>row['tee:'+k])};
  }
  function courseHole(record,n,green='main',tee=''){
    const h={...record?.map?.holes?.[n],...record?.manual?.[n]}, row=record?.survey?.[n]||{};
    const surveySources={};
    if(green!=='main'){
      for(const f of greenFields)delete h[f];
      delete h.greens;delete h.line; // Never use a line/green from the other variant.
    }
    for(const f of greenFields){
      const o=row['green:'+green+':'+f];
      if(o){h[f]=o.point;surveySources[f]=o.source;}
    }
    if(tee){
      delete h.tee;delete h.tees;
      const o=row['tee:'+tee];
      if(o){h.tee=o.point;surveySources.tee=o.source;}
    }
    const surveyHazards=Object.entries(row).filter(([k])=>/^(?:bunker|water):/.test(k))
      .map(([key,value])=>({key,point:value.point,source:value.source}));
    return {...h,...(Object.keys(surveySources).length?{surveySources}:{}),...(surveyHazards.length?{surveyHazards}:{})};
  }
  // Club documentation identifies two greens, not coordinates. Do not guess which green is in play.
  const guavaPars=[4,4,5,3,4,4,3,5,4,5,4,4,3,4,3,4,5,4];
  function isGuava(c){
    return /^guavaberry(?: (?:golf|resort|and|country|club))*$/i.test(normalized(c?.name))&&
      /^(?:|do|dom|dominikanische republik|dominican republic|republica dominicana)$/.test(normalized(c?.country))&&
      Array.isArray(c?.pars)&&c.pars.length===18&&guavaPars.every((p,i)=>p===Number(c.pars[i]));
  }
  const dualGuava=(c,n)=>Number(n)===13&&isGuava(c);
  function coordinate(s){const p=String(s).trim().split(/\s*[;,]\s*/).map(x=>/^-?\d+(?:\.\d+)?$/.test(x)?Number(x):NaN);return point(p)?p:null;}
  return {fields,point,meters,convert,distances,key,legacyKey,catalogMatch,validateBackup,leipzigCourse,capture,shotFix,shotDistance,pack,courseHole,coordinate,route,along,progress,polygonDistance,teePosition,wrapLon,greenVariants,teeColors,surveySlots,surveyOptions,surveyUpdate,dualGuava};
});
