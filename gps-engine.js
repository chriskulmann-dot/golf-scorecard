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
  const key=(c,canonical)=>isEstancia(c)?'la-estancia-do':'course:'+normalized(canonical||c?.name)+':'+normalized(c?.country)+':'+normalized(c?.location||c?.city)+':'+(c?.pars||[]).join(',');
  function capture(position,now=Date.now()){
    const c=position?.coords, p=[c?.latitude,c?.longitude], time=position?.timestamp;
    return point(p)&&Number.isFinite(c.accuracy)&&c.accuracy>=0&&Number.isFinite(time)&&time>=now-30000&&time<=now+5000?
      {point:p,accuracy:c.accuracy,time}:null;
  }
  function validPath(p,n){return Array.isArray(p)&&p.length>=n&&p.length<4000&&p.every(point);}
  function pack(p,match){
    if(p?.schema!==1||p.key!==match||p.attribution!=='© OpenStreetMap contributors'||p.license!=='https://www.openstreetmap.org/copyright'||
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
  return {fields,point,meters,convert,distances,key,capture,pack,courseHole,coordinate};
});
