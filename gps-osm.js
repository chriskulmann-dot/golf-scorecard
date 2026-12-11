(function(root,factory){
  const node=typeof module==='object'&&module.exports;
  const api=factory(node?require('./gps-engine.js'):root.GolfbagGPS);
  if(node)module.exports=api;else root.GolfbagOSM=api;
})(globalThis,function(G){
  'use strict';
  const license='https://opendatacommons.org/licenses/odbl/1-0/';
  const maxElements=1200, maxBytes=2500000;
  const tags={green:'greens',tee:'tees',fairway:'fairways',bunker:'bunkers',water_hazard:'waters',lateral_water_hazard:'waters'};
  const groups=['greens','tees','fairways','bunkers','waters'];
  const codeSets={
    '': 'AD AL AT AX BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SJ SK SM TR UA VA XK',
    '-ca':'AG AI AW BB BL BQ BS BZ CR CU CW DM DO GD GP GT HN HT JM KN KY LC MF MQ MS NI PA PR SV SX TC TT VC VG VI',
    '-na':'BM CA GL MX PM US',
    '-sa':'AR BO BR CL CO EC FK GF GY PE PY SR UY VE',
    '-af':'AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG EH ER ET GA GH GM GN GQ GW KE KM LR LS LY MA MG ML MR MU MW MZ NA NE NG RE RW SC SD SH SL SN SO SS ST SZ TD TG TN TZ UG YT ZA ZM ZW',
    '-oc':'AS AU CC CK CX FJ FM GU KI MH MP NC NF NR NU NZ PF PG PN PW SB TK TO TV UM VU WF WS',
    '-as':'AE AF AM AZ BD BH BN BT CN GE HK ID IL IN IQ IR JO JP KG KH KP KR KW KZ LA LB LK MM MN MO MV MY NP OM PH PK PS QA SA SG SY TH TJ TL TM TW UZ VN YE'
  };
  function provider(country){
    const region=Object.keys(codeSets).find(k=>codeSets[k].split(' ').includes(country));
    return region===undefined?'https://overpass.private.coffee/api/interpreter':'https://ovp.dresel.systems/api'+region+'/interpreter';
  }
  const codes=[...new Set(Object.values(codeSets).join(' ').split(' '))].sort();
  const norm=s=>clean(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const countryNames=(()=>{try{return ['de','en','es','fr'].map(l=>new Intl.DisplayNames([l],{type:'region'}));}catch{return [];}})();
  function countryCode(value){
    const c=clean(value);
    if(!c)return '';
    if(/^[A-Za-z]{2}$/.test(c))return c.toUpperCase();
    const found=codes.filter(code=>countryNames.some(d=>norm(d.of(code))===norm(c)));
    return found.length===1?found[0]:null;
  }
  const clean=s=>typeof s==='string'?s.normalize('NFKC').trim().replace(/\s+/gu,' ').slice(0,130):'';
  const osmKey=x=>x?.type==='way'||x?.type==='relation'?'osm-'+x.type+'-'+x.id:null;
  const idOK=n=>Number.isSafeInteger(n)&&n>0;
  const source=x=>'https://www.openstreetmap.org/'+x.type+'/'+x.id;
  const within=(b,p)=>G.point(p)&&p[0]>=b[0]&&p[0]<=b[2]&&p[1]>=b[1]&&p[1]<=b[3];
  function bbox(extent,where){
    if(!G.point(where))return null;
    if(!Array.isArray(extent)||extent.length!==4||!extent.every(Number.isFinite))return null;
    const [w,n,e,s]=extent;
    if(!G.point([s,w])||!G.point([n,e])||n<=s||e<=w||n-s>.15||e-w>.24)return null;
    const pad=.001;
    return [Math.max(-90,s-pad),Math.max(-180,w-pad),Math.min(90,n+pad),Math.min(180,e+pad)];
  }
  function candidates(raw,requestedCountry=''){
    if(!Array.isArray(raw?.features))throw Error('invalid');
    const results=new Map();
    for(const f of raw.features.slice(0,12)){
      const p=f.properties||{};
      const type={W:'way',R:'relation',N:'node'}[p.osm_type];
      if(!type||!idOK(p.osm_id)||p.osm_key!=='leisure'||p.osm_value!=='golf_course')continue;
      const country=clean(p.countrycode).toUpperCase();
      if(requestedCountry&&country!==requestedCountry)continue;
      const name=clean(p.name), where=f.geometry?.coordinates?.slice(0,2)?.reverse();
      if(!name||!G.point(where))continue;
      const location=[p.district,p.city,p.county,p.state,p.country].map(clean).filter(Boolean);
      const x={type,id:p.osm_id,name,country,place:[...new Set(location)].join(', ').slice(0,240),box:bbox(p.extent,where)};
      const key=type+':'+x.id;
      if(!results.has(key))results.set(key,x);
    }
    return [...results.values()];
  }
  function localReference({name,place,country}){
    const n=norm(name).replace(/[^a-z0-9]+/g,' ').trim();
    const city=norm(place).replace(/[^a-z0-9]+/g,' ').trim();
    const code=countryCode(country);
    if(!/^la estancia(?: golf(?: course 1| resort| club| country club| golf course)?)?$/.test(n)||
       !['','la romana','la estancia','san rafael del yuma','bayahibe','la altagracia'].includes(city)||
       !['','DO'].includes(code))return null;
    if(!city&&!code)return null; // An unqualified name can refer to Spain or elsewhere.
    return {type:'way',id:446230829,name:'La Estancia Golf Resort',country:'DO',place:'La Estancia, San Rafael del Yuma · DO',bundle:'la-estancia-do'};
  }
  function referenceBounds(c,map){
    if(c.bundle!=='la-estancia-do'||map.source!==source(c)||!G.pack(map,c.bundle)||!map.areas.length)return null;
    const [s,w,n,e]=bounds(map.areas);
    return bbox([w,n,e,s],map.areas[0][0]);
  }
  function safeCourse(c){
    return ['way','relation'].includes(c?.type)&&idOK(c.id)&&Array.isArray(c.box)&&c.box.length===4&&
      G.point(c.box.slice(0,2))&&G.point(c.box.slice(2))&&c.box[2]>c.box[0]&&c.box[3]>c.box[1]&&
      c.box[2]-c.box[0]<=.153&&c.box[3]-c.box[1]<=.243;
  }
  function query(c){
    if(!safeCourse(c))throw Error('no-area');
    const kinds='hole|green|tee|fairway|bunker|water_hazard|lateral_water_hazard';
    return '[out:json][timeout:12][maxsize:67108864];('+c.type+'('+c.id+');nwr["golf"~"^('+kinds+')$"]('+c.box.map(x=>x.toFixed(6)).join(',')+'););out geom '+maxElements+';';
  }
  function geometry(e){
    const a=Array.isArray(e.geometry)?e.geometry:e.type==='node'?[e]:[];
    if(a.length>2500)return [];
    const p=a.map(v=>[v?.lat,v?.lon]);
    return p.every(G.point)?p:[];
  }
  const same=(a,b)=>a?.[0]===b?.[0]&&a?.[1]===b?.[1];
  const closed=x=>x.length>=4&&same(x[0],x.at(-1));
  function rings(parts){
    const paths=parts.map(geometry);
    if(paths.some(x=>x.length<2)||paths.length>100)return [];
    const polygons=[];
    while(paths.length){
      let p=paths.shift();
      while(!closed(p)){
        const tail=p.at(-1), i=paths.findIndex(a=>same(tail,a[0])||same(tail,a.at(-1)));
        if(i<0||p.length>2500)return [];
        const next=paths.splice(i,1)[0];
        p=p.concat((same(tail,next[0])?next:next.slice().reverse()).slice(1));
      }
      if(p.length>2500)return [];
      polygons.push(p);
    }
    return polygons;
  }
  function polygons(e){
    if(e.type==='way'){
      const p=geometry(e);
      return {outer:closed(p)?[p]:[],inner:[]};
    }
    if(e.type!=='relation'||!Array.isArray(e.members))return {outer:[],inner:[]};
    const outs=e.members.filter(m=>m.type==='way'&&(m.role==='outer'||m.role===''));
    const ins=e.members.filter(m=>m.type==='way'&&m.role==='inner');
    const outer=rings(outs),inner=rings(ins);
    return {outer:ins.length&&!inner.length?[]:outer,inner};
  }
  function bounds(paths){
    const out=[Infinity,Infinity,-Infinity,-Infinity];
    for(const poly of paths)for(const [lat,lon] of poly){
      out[0]=Math.min(out[0],lat);out[1]=Math.min(out[1],lon);
      out[2]=Math.max(out[2],lat);out[3]=Math.max(out[3],lon);
    }
    return out;
  }
  function inside(p,shape){
    return shape.outer.some(a=>G.polygonDistance(p,a)===0)&&!shape.inner.some(a=>G.polygonDistance(p,a)===0);
  }
  // The approach line must cross the same mapped polygon on both sides of its existing end.
  function greenTargets(line,green){
    const end=line.at(-1), from=line.slice(0,-1).reverse().find(p=>G.meters(p,end)>1);
    if(!from||!inside(end,{outer:[green],inner:[]}))return null;
    const delta=p=>[G.wrapLon(p[1]-end[1]),p[0]-end[0]];
    const v=delta(from).map(x=>-x), cross=(a,b)=>a[0]*b[1]-a[1]*b[0];
    const cuts=[];
    for(let i=1;i<green.length;i++){
      const a=delta(green[i-1]), b=delta(green[i]), e=[b[0]-a[0],b[1]-a[1]];
      const div=cross(v,e);
      if(Math.abs(div)<1e-16)continue;
      const u=cross(a,v)/div, t=cross(a,e)/div;
      if(u>=0&&u<=1)cuts.push(t);
    }
    const front=Math.max(...cuts.filter(t=>t<0)),back=Math.min(...cuts.filter(t=>t>0));
    if(!Number.isFinite(front)||!Number.isFinite(back))return null;
    const point=t=>[end[0]+t*v[1],G.wrapLon(end[1]+t*v[0])];
    const x=point(front),y=point(back),middle=point((front+back)/2),span=G.meters(x,y);
    return span>=2&&span<=110&&[x,y,middle].every(G.point)?{front:x,middle,back:y}:null;
  }
  function number(s,max=18){
    return /^([1-9]|1[0-8])$/.test(String(s))&&Number(s)<=max?Number(s):null;
  }
  const ref=t=>number(t?.ref??t?.['golf:hole']);
  const absentRef=t=>t?.ref===undefined&&t?.['golf:hole']===undefined;
  function convert(c,raw){
    if(!safeCourse(c)||!Array.isArray(raw?.elements)||raw.remark||raw.elements.length>=maxElements)throw Error('incomplete');
    const root=raw.elements.find(e=>e.type===c.type&&e.id===c.id&&e.tags?.leisure==='golf_course');
    if(!root)throw Error('no-area');
    const shape=polygons(root);
    if(!shape.outer.length||shape.outer.length>24||shape.outer.some(p=>p.some(q=>!within(c.box,q))))throw Error('no-area');
    const areas=shape.outer;
    const counts={ways:0,greens:0,tees:0,fairways:0,bunkers:0,waters:0};
    const features=[], lines=[], seen=new Set();
    for(const e of raw.elements){
      if(!['way','relation','node'].includes(e.type)||!idOK(e.id))continue;
      const k=e.type+':'+e.id;
      if(seen.has(k))continue;
      seen.add(k);
      const kind=e.tags?.golf;
      if(kind==='hole'&&e.type==='way'){
        const line=geometry(e),track=G.route(line);
        if(!track||track.length<10||track.length>1000||!inside(line.at(-1),shape))continue;
        const samples=Array.from({length:13},(_,i)=>G.along(track,i/12));
        if(samples.filter(p=>inside(p,shape)).length<8)continue;
        counts.ways++;
        lines.push({e,k,n:ref(e.tags),line,track,samples});continue;
      }
      if(!Object.hasOwn(tags,kind))continue;
      const key=tags[kind],p=geometry(e)[0],poly=polygons(e);
      if((e.type==='node'&&!inside(p,shape))||(e.type!=='node'&&!poly.outer.some(x=>x.some(p=>inside(p,shape)))))continue;
      counts[key]++;
      // Interior rings cannot be shown faithfully in the current package format.
      const usable=poly.outer.length&&!poly.inner.length&&poly.outer.every(x=>x.every(q=>within(c.box,q)));
      features.push({k,key,polys:usable?poly.outer:[],box:usable?bounds(poly.outer):null,point:e.type==='node'?p:null,tag:e.tags,n:ref(e.tags)});
    }
    const official=c.type==='way'&&c.id===28417623?G.leipzigCourse:null;
    const expected=official?18:number(root.tags['golf:holes']??root.tags.holes);
    const used=new Map(groups.map(k=>[k,new Set()])), ambiguous=[], holes={};
    const selected=[];
    for(let n=1;n<=18;n++){
      const options=lines.filter(x=>x.n===n);
      if(!options.length)continue;
      const fits=official?options.filter(x=>number(x.e.tags.par,6)===official.pars[n-1]&&number(x.e.tags.handicap)===official.idx[n-1]):options;
      if(fits.length!==1){ambiguous.push(n);continue;}
      selected.push(fits[0]);
    }
    for(const row of selected){
      const {n,line,samples,e}=row,start=line[0],end=line.at(-1);
      const h={line,sourceObjects:{line:row.k}};
      if(number(e.tags.par,6)>=3)h.par=Number(e.tags.par);
      if(number(e.tags.handicap))h.strokeIndex=Number(e.tags.handicap);
      function attach(key,items){
        const geometry=items.flatMap(x=>x.polys);
        if(geometry.length&&geometry.length<=40){
          h[key]=geometry;h.sourceObjects[key]=items.filter(x=>x.polys.length).map(x=>x.k);
          items.filter(x=>x.polys.length).forEach(x=>used.get(key).add(x.k));
        }
      }
      const greens=features.filter(x=>x.key==='greens'&&(x.n===n||absentRef(x.tag)))
        .flatMap(x=>x.polys.filter(p=>G.polygonDistance(end,p)===0).map(p=>({...x,polys:[p]})));
      if(greens.length===1&&lines.filter(x=>G.polygonDistance(x.line.at(-1),greens[0].polys[0])===0).length===1){
        attach('greens',greens);
        const derived=greenTargets(line,greens[0].polys[0]);
        if(derived)Object.assign(h,derived);
      }
      const tees=features.filter(x=>{
        if(x.key!=='tees'||(x.n!==n&&!absentRef(x.tag)))return false;
        const hits=r=>x.polys.some(p=>G.polygonDistance(r.line[0],p)===0)||
          (x.n===n&&x.point&&G.meters(r.line[0],x.point)<=35);
        return hits(row)&&lines.filter(hits).length===1;
      });
      attach('tees',tees);
      const teePoints=tees.filter(x=>x.point);
      if(teePoints.length===1&&!h.tees){h.tee=teePoints[0].point;h.sourceObjects.tee=teePoints[0].k;used.get('tees').add(teePoints[0].k);}
      for(const key of ['fairways','bunkers','waters']){
        const items=features.filter(x=>{
          if(x.key!==key||!x.polys.length||(x.n!==n&&!absentRef(x.tag)))return false;
          // Unnumbered nearby hazards are only used when the nearest routing is unambiguous.
          const margin=0.0005,lonM=margin/Math.max(.002,Math.cos(Math.max(Math.abs(x.box[0]),Math.abs(x.box[2]))*Math.PI/180));
          const band=[x.box[0]-margin,x.box[1]-lonM,x.box[2]+margin,x.box[3]+lonM];
          const distance=r=>{
            const near=r.samples.filter(q=>within(band,q));
            return Math.min(...x.polys.flatMap(p=>near.map(q=>G.polygonDistance(q,p))));
          };
          const d=distance(row);
          return d<=(key==='fairways'?12:35)&&lines.every(other=>other===row||distance(other)>d+8);
        });
        attach(key,items);
      }
      holes[n]=h;
    }
    const summary={...counts,expected,ambiguous,numbered:selected.length,unassignedRoutes:counts.ways-selected.length,
      complete:Object.values(holes).filter(h=>['front','middle','back'].every(k=>G.point(h[k]))).length,
      assigned:Object.fromEntries(groups.map(k=>[k,used.get(k).size]))};
    const map={schema:1,key:osmKey(c),name:clean(root.tags.name)||clean(c.name),country:c.country,
      layout:'OpenStreetMap',attribution:'© OpenStreetMap contributors',license,source:source(c),
      areas,holes,osm:true,place:clean(c.place),osmSummary:summary};
    if(!G.pack(map,map.key))throw Error('invalid');
    return map;
  }
  const memo=new Map();
  let busy=false;const next=new Map();
  async function request(key,url,opts,ttl,parse){
    const storage=typeof window!=='undefined'&&window.caches?await window.caches.open('golfbag-osm-lookup-v1').catch(()=>null):null;
    const cacheURL=storage?new URL('./__osm_lookup?'+new URLSearchParams({key}),window.location.href).href:null;
    const check=record=>record&&Date.now()-record.at<ttl;
    const memory=memo.get(key);
    if(check(memory))return memory.data;
    if(storage){
      try{
        const hit=await storage.match(cacheURL),cached=hit&&await hit.json();
        if(check(cached)){
          const result=parse(cached.raw);
          memo.set(key,{at:cached.at,data:result});return result;
        }
      }catch{}
    }
    if(typeof navigator!=='undefined'&&navigator.onLine===false)throw Error('offline');
    const origin=new URL(url).origin;
    if(busy||Date.now()<(next.get(origin)||0))throw Error('wait');
    busy=true;next.set(origin,Date.now()+1800);
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),22000);
    try{
      const response=await fetch(url,{...opts,signal:ctrl.signal,credentials:'omit',referrerPolicy:'origin'});
      if(response.status===429){
        next.set(origin,Date.now()+Math.min(600000,Math.max(30000,(Number(response.headers.get('Retry-After'))||0)*1000)));
        throw Error('wait');
      }
      if(!response.ok)throw Error('network');
      if(Number(response.headers.get('Content-Length'))>maxBytes)throw Error('incomplete');
      const reader=response.body?.getReader();
      if(!reader)throw Error('invalid');
      let size=0,text='';const decoder=new TextDecoder();
      while(true){
        const {done,value}=await reader.read();if(done)break;
        size+=value.byteLength;
        if(size>maxBytes){ctrl.abort();throw Error('incomplete');}
        text+=decoder.decode(value,{stream:true});
      }
      const raw=JSON.parse(text+decoder.decode()),data=parse(raw),at=Date.now();
      if(memo.size>=24)memo.delete(memo.keys().next().value);
      memo.set(key,{at,data});
      if(storage){
        try{
          const old=await storage.keys();
          for(const k of old.slice(0,Math.max(0,old.length-11)))await storage.delete(k);
          await storage.put(cacheURL,new Response(JSON.stringify({at,raw}),{headers:{'Content-Type':'application/json'}}));
        }catch{} // Search still works with unavailable temporary cache.
      }
      return data;
    }catch(e){if(e.name==='AbortError')throw Error('timeout');throw e;}
    finally{clearTimeout(timer);busy=false;}
  }
  function search({name,place,country}){
    country=countryCode(country);
    if(country===null)throw Error('country');
    const q=[clean(name),clean(place)].filter(Boolean).join(', ')||country;
    if(q.length<3&&!(country&&q===country))throw Error('short');
    const url=new URL('https://photon.komoot.io/api/');
    if(q!==country)url.searchParams.set('q',q);
    else url.searchParams.set('q','Golf');
    if(country)url.searchParams.set('countrycode',country);
    url.searchParams.set('osm_tag','leisure:golf_course');url.searchParams.set('limit','10');
    return request('search:'+url.search,url,{method:'GET'},7*864e5,raw=>candidates(raw,country));
  }
  function preview(c){
    const body=new URLSearchParams({data:query(c)});
    return request('geometry:'+osmKey(c)+':'+c.box.join(','),provider(c.country),{method:'POST',body},864e5,raw=>convert(c,raw));
  }
  return {query,candidates,convert,greenTargets,provider,countryCode,localReference,referenceBounds,search,preview};
});
