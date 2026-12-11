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
  const key=(c,canonical)=>isEstancia(c)?'la-estancia-do':isLeipzig(c)?'golfpark-leipzig':legacyKey(c,canonical);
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
        ||!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!['map','manual'].includes(k)))throw Error('Invalid GPS entry');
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
  function validPath(p,n){return Array.isArray(p)&&p.length>=n&&p.length<4000&&p.every(point);}
  function pack(p,match){
    if(p?.schema!==1||p.key!==match||p.attribution!=='© OpenStreetMap contributors'||!['https://www.openstreetmap.org/copyright','https://opendatacommons.org/licenses/odbl/1-0/'].includes(p.license)||
       typeof p.source!=='string'||!/^https:\/\/www\.openstreetmap\.org\/(?:way|relation)\/\d+$/.test(p.source)||
       !Array.isArray(p.areas)||p.areas.length>24||!p.areas.every(a=>validPath(a,4))||!p.holes||Array.isArray(p.holes)||typeof p.holes!=='object')return false;
    return Object.entries(p.holes).every(([n,h])=>/^(?:[1-9]|1[0-8])$/.test(n)&&h&&
      fields.every(k=>h[k]===undefined||point(h[k]))&&
      (h.line===undefined||validPath(h.line,2))&&
      ['greens','tees','bunkers','waters'].every(k=>h[k]===undefined||
        (Array.isArray(h[k])&&h[k].length<=40&&h[k].every(v=>validPath(v,4)))));
  }
  function courseHole(record,n){return {...record?.map?.holes?.[n],...record?.manual?.[n]};}
  function coordinate(s){const p=String(s).trim().split(/\s*[;,]\s*/).map(x=>/^-?\d+(?:\.\d+)?$/.test(x)?Number(x):NaN);return point(p)?p:null;}
  return {fields,point,meters,convert,distances,key,legacyKey,catalogMatch,validateBackup,leipzigCourse,capture,pack,courseHole,coordinate};
});
