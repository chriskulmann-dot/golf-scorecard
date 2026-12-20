/* Offline world map; shared projection for boundaries, islands and real golf positions. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;else root.GolfWorldMap=api;
})(globalThis,function(){
 'use strict';
 const W=1000,H=490,a=1.340264,b=-.081106,c=.000893,d=.003796,rad=Math.PI/180,m=Math.sqrt(3)/2;
 // Equal Earth (Šavrič, Patterson & Jenny); mathematical formula, no external library.
 function raw(lat,lon){
  const t=Math.asin(m*Math.sin(lat*rad)),t2=t*t,t6=t2*t2*t2;
  return [lon*rad*Math.cos(t)/(m*(a+3*b*t2+t6*(7*c+9*d*t2))),t*(a+b*t2+t6*(c+d*t2))];
 }
 const extent=raw(0,180)[0],scale=484/extent;
 function project(lat,lon){const [x,y]=raw(lat,lon);return [W/2+x*scale,H/2-y*scale];}
 function legacy(x,y){return project(90-y*179.999/500,x*360/1000-180);}
 // Same renderer for the three atlases. Regional source paths are stored as
 // linear lon/lat coordinates in their original viewBox; use a uniform scale
 // with longitude adjusted for the map's mid-latitude to avoid stretching.
 const WORLD={w:W,h:H,max:250,project,legacy};
 function mapFrame(kind='world'){
  if(kind==='world')return WORLD;
  const config=kind==='germany'
   ?{bounds:[5.6,47,15.4,55.4],source:[630,860],w:760,h:860,max:80}
   :{bounds:[-31,31,55,82],source:[980,760],w:1000,h:760,max:100};
  const [west,south,east,north]=config.bounds,[sw,sh]=config.source;
  let project;
  if(kind==='europe'){
   // Lambert conformal conic, standard parallels 35°/65°, central
   // meridian 15°E: southern Europe is not squeezed by a single latitude scale.
   const p1=35*rad,p2=65*rad,n=Math.log(Math.cos(p1)/Math.cos(p2))/Math.log(Math.tan(Math.PI/4+p2/2)/Math.tan(Math.PI/4+p1/2));
   const F=Math.cos(p1)*Math.tan(Math.PI/4+p1/2)**n/n;
   const raw=(lat,lon)=>{const rho=F/Math.tan(Math.PI/4+lat*rad/2)**n,theta=n*(lon-15)*rad;return [rho*Math.sin(theta),-rho*Math.cos(theta)];};
   const points=[];
   for(let lat=south;lat<=north;lat++)for(let lon=west;lon<=east;lon++)points.push(raw(lat,lon));
   const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),xmin=Math.min(...xs),xmax=Math.max(...xs),ymin=Math.min(...ys),ymax=Math.max(...ys);
   const m=Math.min((config.w-20)/(xmax-xmin),(config.h-20)/(ymax-ymin));
   const left=(config.w-(xmax-xmin)*m)/2,top=(config.h-(ymax-ymin)*m)/2;
   project=(lat,lon)=>{const [x,y]=raw(lat,lon);return [left+(x-xmin)*m,top+(ymax-y)*m];};
  }else{
   const cos=Math.cos((south+north)*rad/2),dx=(east-west)*cos,dy=north-south;
   const m=Math.min((config.w-20)/dx,(config.h-20)/dy);
   const left=(config.w-dx*m)/2,top=(config.h-dy*m)/2;
   project=(lat,lon)=>[left+(lon-west)*cos*m,top+(north-lat)*m];
  }
  return {...config,project,legacy:(x,y)=>project(north-y/sh*(north-south),west+x/sw*(east-west)),
   contains:([lat,lon])=>lat>=south&&lat<=north&&lon>=west&&lon<=east};
 }
 const fixed=n=>String(+n.toFixed(4));
 const pair=(x,y)=>fixed(x)+','+fixed(y);
 const shapes=new WeakMap();
 function geometry(map,frame=WORLD){
  if(!shapes.has(map))shapes.set(map,map.regions.map(r=>({...r,xy:frame.legacy(r.x,r.y),
   path:(r.path||'').replace(/(-?[0-9.]+),(-?[0-9.]+)/g,(_,x,y)=>pair(...frame.legacy(+x,+y)))})));
  return shapes.get(map);
 }
 const point=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=90&&Math.abs(p[1])<=180&&(p[0]!==0||p[1]!==0);
 const num=v=>typeof v==='number'||typeof v==='string'&&v.trim()?Number(v):NaN;
 function explicit(c){
  // Only course metadata; never live position, country centroid or geocoded guess.
  const direct=[num(c.latitude??c.lat??c.location?.lat??c.location?.latitude),num(c.longitude??c.lng??c.lon??c.location?.lng??c.location?.longitude)];
  const geo=c.geometry?.type==='Point'&&Array.isArray(c.geometry.coordinates)?c.geometry.coordinates.slice(0,2).reverse():null;
  return [c.coursePoint,direct,geo].find(point);
 }
 const landmark=r=>[r?.holes?.[1]?.line?.[0],r?.holes?.[1]?.tee,r?.holes?.[1]?.middle,r?.areas?.[0]?.[0]].find(point);
 function locations(roster,publicPins,normalize,records={},countryOf=x=>x.countryCode||x.country){
  const lookup=new Map();
  for(const p of publicPins){
   if(!point(p.point))continue;
   for(const n of p.names){
    const k=p.country+':'+normalize(n);
    if(!lookup.has(k))lookup.set(k,[]);
    lookup.get(k).push(p);
   }
  }
  const pins=[];
  for(const course of roster.allCourses.values()){
   if(!course.country)continue;
   if(point(course.mapPoint)){pins.push({course,point:course.mapPoint,precision:'manual'});continue;}
   const local=[],provided=[];
   for(const s of course.mapSources||[]){
    if(countryOf(s)!==course.country)continue;
    const found=explicit(s);
    if(found)provided.push({point:found});
    // Imported OSM packages require an explicit association with the played course.
    const map=Object.hasOwn(records,s.osmKey||'')?records[s.osmKey]?.map:null;
    if(map?.country===course.country&&landmark(map))local.push({point:landmark(map),source:map.source});
   }
   const known=new Set([...course.managementNames,course.name].flatMap(n=>lookup.get(course.country+':'+normalize(n))||[]));
   // Ambiguous catalog identities (e.g. two layouts with the exact same name) do not get guessed.
   const result=provided[0]||local[0]||(known.size===1?[...known][0]:null);
   if(result)pins.push({course,...result});
  }
  return pins;
 }
 function locationContext(){
  const S=globalThis.GolfbagTravelStats,M=globalThis.GolfTravelMaps;
  const index=S.regionIndex(M.world.regions);
  return {publicPins:globalThis.GolfWorldPublicPins||[],normalize:S.key,records:globalThis.GolfbagGPSStore?.records()||{},
   countryOf:c=>S.resolveCountry(c.territory||c.countryCode||c.country,index)};
 }
 function coverageFor(roster){
  const opt=locationContext(),pins=new Map(locations(roster,opt.publicPins,opt.normalize,opt.records,opt.countryOf).map(p=>[p.course.key,p]));
  return [...roster.allCourses.values()].map(course=>{
   const pin=pins.get(course.key);
   return {course,pin,countryMissing:!course.country,pointMissing:!pin&&!point(course.mapPoint)&&
    (!!course.country||![...(course.mapSources||[])].some(c=>explicit(c)))};
  });
 }
 function groups(roster,normalize){
  const out=new Map(roster.byRegion);
  for(const c of roster.allCourses.values()){
   if(!c.country){
    const label=typeof c.rawCountry==='string'?c.rawCountry.trim():'';
    const id='unknown:'+normalize(label);
    if(!out.has(id))out.set(id,[]);
    const history=[...c.entries,...c.visits,...(c.history||[])];
    out.get(id).push(...(history.length?history:[{date:'',course:c,evidence:true}]));
   }
  }
  return out;
 }
 function limit(v,frame=WORLD){
  const z=Math.max(1,Math.min(frame.max,v.z));
  return {...v,z,x:Math.max(0,Math.min(frame.w-frame.w/z,v.x)),y:Math.max(0,Math.min(frame.h-frame.h/z,v.y))};
 }
 function move(v,z,anchor,target=anchor,frame=WORLD){
  z=Math.max(1,Math.min(frame.max,z));
  return limit({z,x:v.x+frame.w*anchor.x/v.z-frame.w*target.x/z,y:v.y+frame.h*anchor.y/v.z-frame.h*target.y/z},frame);
 }
 // Geographic vicinity, independent of zoom and screen width. At world
 // scale, visually overlapping markers may actually be hundreds of km apart.
 function nearbyCourses(selected,pins,radiusKm=20){
  const [lat,lon]=selected.point;
  const km=p=>{
   const dlat=(p.point[0]-lat)*rad,dlon=(p.point[1]-lon)*rad;
   const a=Math.sin(dlat/2)**2+Math.cos(lat*rad)*Math.cos(p.point[0]*rad)*Math.sin(dlon/2)**2;
   return 6371*2*Math.asin(Math.sqrt(Math.min(1,a)));
  };
  return [selected,...pins.filter(p=>p.course.key!==selected.course.key&&km(p)<=radiusKm)];
 }
 const isoFlag=id=>/^[A-Z]{2}$/.test(id)?String.fromCodePoint(...[...id].map(s=>127397+s.charCodeAt(0))):'';
 // Catalog points are facility locations only. Never add them to the roster,
 // include them in region counts, or pass them to the GPS distance engine.
 function clusterCatalog(points,view,w,h,pixels){
  const span=w/view.z, height=h/view.z, cell=span*34/Math.max(240,pixels);
  const bins=new Map();
  let lo=0,hi=points.length;
  while(lo<hi){const mid=(lo+hi)>>>1;if(points[mid].x<view.x)lo=mid+1;else hi=mid;}
  for(let i=lo;i<points.length&&points[i].x<=view.x+span;i++){
   const p=points[i];if(p.y<view.y||p.y>view.y+height)continue;
   const key=Math.floor((p.x-view.x)/cell)+':'+Math.floor((p.y-view.y)/cell);
   const b=bins.get(key)||{n:0,x:0,y:0,examples:[]};
   b.n++;b.x+=p.x;b.y+=p.y;if(b.examples.length<8)b.examples.push(p);
   bins.set(key,b);
  }
  return [...bins.values()].map(b=>({...b,x:b.x/b.n,y:b.y/b.n}));
 }
 function catalogLocations(rows,projectPoint){
  return rows.flatMap(p=>{
   const [lat,lon]=p.coords||[];
   if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180||(!lat&&!lon))return [];
   const [x,y]=projectPoint(lat,lon);
   return [{id:p.id,name:String(p.name||''),country:String(p.country||''),city:String(p.city||''),x,y}];
  }).sort((a,b)=>a.x-b.x);
 }
 function mount(host,ctx){
  const {roster,map,t,el,svg,button,onPick,onCourse,normalize,countryOf}=ctx;
  const kind=ctx.kind||'world',world=kind==='world',germany=kind==='germany',frame=mapFrame(kind);
  const W=frame.w,H=frame.h,project=frame.project;
  const geo=geometry(map,frame),byId=new Map(geo.map(r=>[r.id,r])),locale=t('de','en');
  const scope=world?groups(roster,normalize):roster.byRegion;
  const standalone=(world?[...scope]:[]).filter(([k])=>k.startsWith('unknown:')).map(([id,entries])=>({id,label:entries[0].course.rawCountry||t('Land nicht zugeordnet','Country not assigned')}));
  const regionOf=course=>germany?course.state:course.country;
  const inScope=c=>world||(germany?c.country==='DE':byId.has(c.country));
  const pins=locations(roster,globalThis.GolfWorldPublicPins||[],normalize,ctx.records,countryOf)
   .filter(p=>inScope(p.course)&&(world||frame.contains(p.point)));
  const root=el('div',null,{class:'gw-world',id:'golfWorldMap','data-atlas-kind':kind});
  const head=el('header',null,{class:'gw-header'});
  const copy=el('div');copy.append(el('small',t('MEINE GOLFWELT','MY GOLF WORLD')),el('h3',world?t('Weltkarte','World map'):germany?t('Deutschland','Germany'):t('Europa','Europe')));
  const n=[...roster.allCourses.values()].filter(inScope).length;
  const played=geo.filter(r=>scope.has(r.id)).length;
  head.append(copy,el('span',n+' '+(n===1?t('Golfplatz','course'):t('Golfplätze','courses')),{class:'gw-count'}));
  const canvas=svg('svg',{viewBox:'0 0 '+W+' '+H,'aria-label':world?t('Interaktive Weltkarte','Interactive world map'):germany?t('Interaktive Deutschlandkarte','Interactive map of Germany'):t('Interaktive Europakarte','Interactive map of Europe'),class:'gw-svg',style:'aspect-ratio:'+W+'/'+H,tabindex:'0',role:'group'});
  const viewport=el('div',null,{class:'gw-viewport'});viewport.append(canvas);
  const view={x:0,y:0,z:1},symbols=[];
  let selectedPin='',catalogMode=false,catalogPoints=[],catalogEpoch=0,catalogFrame=0;
  const catalogLayer=svg('g',{'data-gw-catalog-layer':'',class:'gw-catalog-layer'});
  const catalogNotice=el('p',null,{class:'gw-tip',role:'status'});
  const wishes=world&&Array.isArray(ctx.wishes)?ctx.wishes:null;
  const wishLayer=svg('g',{'data-gw-wish-layer':'',class:'gw-wish-layer',style:'display:none'});
  const personalCaption=t('Meine gespielten Golfplätze','My played courses');
  const catalogCaption=t('Alle Golfplätze weltweit','All golf courses worldwide');
  const catalogAPI=globalThis.GolfbagOpenGCCatalog;
  const mode=el('select',null,{'aria-label':t('Golfplatzebene','Course map layer'),'data-gw-catalog-mode':''});
  mode.append(el('option',personalCaption,{value:'personal'}),el('option',catalogCaption,{value:'catalog'}));
  if(!catalogAPI?.mapPoints)mode.querySelector('[value=catalog]').remove();
  if(wishes)mode.append(el('option',t('Meine Wunschplätze','My wishlist courses'),{value:'wishlist'}));
  const catalogCredit=el('a','OpenGC · ODbL 1.0',{href:'https://opendatacommons.org/licenses/odbl/1-0/',target:'_blank',rel:'noopener'});
  const pinChoices=el('div',null,{class:'gw-pin-choices',hidden:'hidden','aria-live':'polite'});
  const clearChoices=()=>{selectedPin='';pinChoices.hidden=true;pinChoices.replaceChildren();};
  let gesture,blockClick=false,blockTimer;
  const viewportPoint=e=>{
   const rect=canvas.getBoundingClientRect();
   return {x:(e.clientX-rect.left)/rect.width,y:(e.clientY-rect.top)/rect.height};
  };
  const pickRegion=id=>{
   if(mode.value==='wishlist'){wishList();return;}
   clearChoices();dropdown.value=id;
   for(const n of canvas.querySelectorAll('[data-region]'))n.classList.toggle('gt-selected',n.dataset.region===id);
   onPick(id,byId.get(id)||standalone.find(r=>r.id===id),scope.get(id)||[],pins.filter(p=>regionOf(p.course)===id));
  };
  function action(node,label,fn){
   node.setAttribute('role','button');node.setAttribute('tabindex','-1');
   node.setAttribute('aria-label',label);const title=svg('title');title.textContent=label;node.append(title);
   let touchedAt=-Infinity;
   // Some mobile browsers do not synthesize click after a touch on an SVG.
   // Activate a stationary single-finger release; never a pinch or drag.
   node.addEventListener('pointerup',e=>{
    if(e.pointerType==='touch'&&!blockClick&&pointers.size===1&&pointers.has(e.pointerId)&&gesture?.action===node){
     touchedAt=performance.now();e.preventDefault();fn();
    }
   });
   node.addEventListener('click',e=>{
    if(e.detail!==0&&performance.now()-touchedAt<600)return;
    if(!blockClick||e.detail===0)fn();
   });
  }
  for(const r of geo){
   if(!r.path)continue;
   const node=svg('path',{d:r.path,'fill-rule':'evenodd','data-region':r.id,class:'gt-region'+(scope.has(r.id)?' gt-played':'')});
   action(node,r[locale],()=>pickRegion(r.id));canvas.append(node);
  }
  for(const r of [...geo].sort((a,b)=>Number(scope.has(a.id))-Number(scope.has(b.id)))){
   if((!r.tiny&&r.path)||!r.xy.every(Number.isFinite))continue;
   const node=svg('g',{'data-region':r.id,class:'gw-point gt-region gt-marker'+(scope.has(r.id)?' gt-played':'')});
   // Tiny islands remain reachable with the country selector too.
   node.append(svg('circle',{r:'7',class:'gw-hit'}),svg('circle',{r:'2.7',class:'gw-dot'}));
   action(node,r[locale],()=>pickRegion(r.id));symbols.push([node,r.xy,1]);canvas.append(node);
  }
  const symbolScale=()=>Math.max(.75,Math.min(2.2,690/(canvas.getBoundingClientRect().width||W)))/view.z;
  function openPin(selected){
   pickRegion(regionOf(selected.course)||'');
   selectedPin=selected.course.key;
   const nearby=nearbyCourses(selected,pins);
   // Always show the same compact chooser, including for a single golf course.
   pinChoices.append(el('strong',t('Golfplätze an dieser Stelle','Courses near this point')));
   for(const p of nearby.sort((a,b)=>a.course.name.localeCompare(b.course.name,locale))){
    const suffix=p.precision==='historical'||p.precision==='historical-address'?t(' · ehem.',' · former'):p.precision==='resort'?t(' · Resort',' · resort'):'';
    pinChoices.append(button(isoFlag(p.course.country)+' '+p.course.name+suffix,()=>onCourse(p.course.key),{class:'gw-pin-choice','data-gw-choice':p.course.key}));
   }
   pinChoices.hidden=false;
  }
  for(const pin of pins){
   const {course,point:p,precision}=pin;
   const node=svg('g',{'data-gw-course':course.key,class:'gw-flag'});
   node.append(svg('circle',{cx:0,cy:-7,r:22,class:'gw-hit'}),
    svg('circle',{cx:0,cy:-7,r:8,class:'gw-pin-disc'}),
    svg('path',{d:'M0 0V-13L6-10 0-7 M-3 0H3',class:'gw-pin-flag'}));
   action(node,course.name,()=>openPin(pin));
   if(precision==='facility')node.querySelector('title').textContent+=' · '+t('Platzlage','Course location');
   if(precision==='manual')node.querySelector('title').textContent+=' · '+t('Manuell gesetzt','Manually set');
   if(precision==='historical')node.querySelector('title').textContent+=' · '+t('Ehemaliges Golfplatzgelände','Former golf course site');
   if(precision==='historical-address')node.querySelector('title').textContent+=' · '+t('Historische Adresse (ungefähre Lage)','Historical address (approximate location)');
   if(precision==='resort')node.querySelector('title').textContent+=' · '+t('Resortlage, keine Abschlagposition','Resort location, not a tee position');
   symbols.push([node,project(...p),1]);canvas.append(node);
  }
  const wishList=()=>{
   clearChoices();
   pinChoices.append(el('strong',t('Meine Wunschplätze','My wishlist courses')));
   if(!wishes.length)pinChoices.append(el('p',t('Noch keine offenen Wünsche.','No pending wishes yet.')));
   for(const w of wishes){
    pinChoices.append(el('div',[w.name,w.location,w.country,w.point?null:t('Ohne Kartenposition','No map location')].filter(Boolean).join(' · ')));
   }
   pinChoices.append(button(t('Wunschliste verwalten','Manage wishlist'),e=>ctx.onWishlist?.(e.currentTarget),{class:'gw-pin-choice'}));
   pinChoices.hidden=false;
  };
  for(const w of wishes||[]){
   if(!point(w.point))continue;
   const node=svg('g',{'data-gw-course':'wish:'+w.id,class:'gw-wish-marker'});
   node.append(svg('circle',{r:17,class:'gw-hit'}),svg('path',{d:'M0-9 2.6-3 9-2 4 2 5.5 8 0 5 -5.5 8 -4 2 -9-2 -2.6-3Z',class:'gw-wish-symbol'}));
   const open=()=>{
    clearChoices();pinChoices.append(el('strong','★ '+w.name),el('p',[w.location,w.country,t('Wunschplatz','Wishlist course')].filter(Boolean).join(' · ')),
     button(t('Wunschliste verwalten','Manage wishlist'),e=>ctx.onWishlist?.(e.currentTarget),{class:'gw-pin-choice'}));
    pinChoices.hidden=false;
   };
   action(node,w.name,open);node.setAttribute('tabindex','0');
   node.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();open();}});
   symbols.push([node,project(...w.point),1]);wishLayer.append(node);
  }
  canvas.append(catalogLayer,wishLayer);
  function renderCatalog(){
   catalogFrame=0;
   if(!catalogMode||!canvas.isConnected)return;
   const width=canvas.getBoundingClientRect().width||W,s=symbolScale();
   const frag=document.createDocumentFragment();
   for(const b of clusterCatalog(catalogPoints,view,W,H,width)){
    const no=b.n===1, p=b.examples[0], label=no?p.name:(b.n+' '+t('Golfplätze','courses'));
    const node=svg('g',{transform:'translate('+b.x+' '+b.y+') scale('+s+')','data-gw-course':'catalog',class:'gw-catalog-point'});
    node.append(svg('circle',{r:16,class:'gw-hit'}),svg('circle',{r:no?5:11,fill:no?'#99dfd1':'#165f6a',stroke:'#c6fcef','stroke-width':1.3}));
    if(!no){const number=svg('text',{'text-anchor':'middle',y:3,fill:'#fff','font-size':b.n>=1000?'6':'8','pointer-events':'none'});number.textContent=b.n;node.append(number);}
    action(node,label,()=>{
     clearChoices();
     if(!no&&view.z<frame.max){
      const z=Math.min(view.z*2.5,frame.max);set(limit({z,x:b.x-W/z/2,y:b.y-H/z/2},frame));return;
     }
     pinChoices.append(el('strong',label));
     for(const q of b.examples)pinChoices.append(el('div',[q.name,q.city,q.country].filter(Boolean).join(' · ')));
     if(b.n>b.examples.length)pinChoices.append(el('small',t('Weitere Plätze findest du über die OpenGC-Suche.','Find more courses in OpenGC search.')));
     pinChoices.append(el('small',t('OpenGC · Platzlage, kein Grünziel','OpenGC · Course location, not a green target')));
     pinChoices.hidden=false;
    });frag.append(node);
   }
   catalogLayer.replaceChildren(frag);
  }
  function repaintCatalog(){
   if(catalogMode&&!catalogFrame)catalogFrame=requestAnimationFrame(renderCatalog);
  }
  async function switchCatalog(){
   const ticket=++catalogEpoch;
   catalogMode=mode.value==='catalog';
   const wishing=mode.value==='wishlist';
   canvas.classList.toggle('gw-wishlist-active',wishing);
   wishLayer.style.display=wishing?'':'none';
   picker.hidden=wishing;ctx.detail.hidden=wishing;
   flags.hidden=wishing;count.hidden=wishing;legend.hidden=wishing;
   canvas.classList.toggle('gw-catalog-active',catalogMode);
   catalogNotice.hidden=!catalogMode;catalogCredit.hidden=!catalogMode;clearChoices();
   if(!catalogMode){catalogLayer.replaceChildren();if(wishing)wishList();return;}
   catalogNotice.textContent=t('Golfplätze werden geladen …','Loading courses …');
   try{
    const rows=await catalogAPI.mapPoints();
    if(ticket!==catalogEpoch||!root.isConnected)return;
    catalogPoints=catalogLocations(rows,project);
    catalogNotice.textContent=catalogPoints.length
     ?catalogPoints.length.toLocaleString(locale)+' '+t('Platzlagen · keine Grünziele','course locations · not green targets')
     :t('Importiere zuerst einen OpenGC-Katalog unter Platzsuche.','Import an OpenGC catalog in course search first.');
    repaintCatalog();
   }catch{
    if(ticket===catalogEpoch)catalogNotice.textContent=t('OpenGC-Katalog konnte nicht geladen werden.','The OpenGC catalog could not be loaded.');
   }
  }
  mode.onchange=switchCatalog;
  const tool=el('div',null,{class:'gw-tools'});
  const middle={x:.5,y:.5};
  const minus=button('−',()=>set(move(view,view.z/1.55,middle,middle,frame)),{'aria-label':t('Verkleinern','Zoom out')});
  const plus=button('+',()=>set(move(view,view.z*1.55,middle,middle,frame)),{'aria-label':t('Vergrößern','Zoom in')});
  const reset=button(world?t('Weltansicht','World view'):t('Übersicht','Overview'),()=>set({x:0,y:0,z:1}),{class:'gw-reset'});
  const flags=button(t('⚑ Fahnen','⚑ Pins'),()=>{
   const visible=canvas.classList.toggle('gw-hide-pins')===false;
   flags.setAttribute('aria-pressed',String(visible));
  },{class:'gw-reset gw-flags-toggle','aria-pressed':'true'});
  tool.append(minus,plus,reset,flags);viewport.append(tool);
  function set(v){
   Object.assign(view,v);
   canvas.classList.toggle('gw-overview',view.z<2.5);
   canvas.setAttribute('viewBox',[view.x,view.y,W/view.z,H/view.z].join(' '));
   // At narrow phone widths preserve readable flags and generous touch targets.
   const s=symbolScale();
   for(const [node,[x,y],extra] of symbols)node.setAttribute('transform','translate('+x+' '+y+') scale('+s*extra+')');
   repaintCatalog();
   minus.disabled=view.z<=1;plus.disabled=view.z>=frame.max;reset.disabled=view.z===1;
  }
  let pointers=new Map();
  const two=()=>{const [a,b]=[...pointers.values()];return b?{p:{x:(a.x+b.x)/2,y:(a.y+b.y)/2},d:Math.hypot((a.x-b.x)*W,(a.y-b.y)*H)}:{p:a,d:0};};
  canvas.addEventListener('pointerdown',e=>{
   if(e.button!==0||pointers.size>=2)return;
   clearTimeout(blockTimer);if(!pointers.size)blockClick=false;
   pointers.set(e.pointerId,viewportPoint(e));
   gesture={...two(),v:{...view},action:e.target.closest?.('[data-gw-course],[data-region]')};
   if(pointers.size===2)blockClick=true;
  });
  canvas.addEventListener('pointermove',e=>{
   if(!pointers.has(e.pointerId))return;
   pointers.set(e.pointerId,viewportPoint(e));const g=two();
   if(!blockClick&&Math.hypot((g.p.x-gesture.p.x)*W,(g.p.y-gesture.p.y)*H)<9)return;
   if(!blockClick){blockClick=true;try{canvas.setPointerCapture(e.pointerId);}catch{}}
   set(move(gesture.v,gesture.d>0?gesture.v.z*g.d/gesture.d:gesture.v.z,gesture.p,g.p,frame));
  });
  const up=e=>{
   if(!pointers.delete(e.pointerId))return;
   if(pointers.size)gesture={...two(),v:{...view}};
   else {gesture=null;blockTimer=setTimeout(()=>blockClick=false,350);}
  };
  for(const event of ['pointerup','pointercancel','lostpointercapture','pointerleave'])canvas.addEventListener(event,up);
  canvas.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();set(move(view,view.z*Math.exp(-e.deltaY*.008),viewportPoint(e),viewportPoint(e),frame));},{passive:false});
  canvas.addEventListener('keydown',e=>{
   const k=e.key;
   if(k==='+'||k==='=')set(move(view,view.z*1.55,middle,middle,frame));
   else if(k==='-')set(move(view,view.z/1.55,middle,middle,frame));
   else if(k==='Home')set({x:0,y:0,z:1});
   else if(k.startsWith('Arrow')){
    const [dx,dy]=({ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]})[k]||[0,0];
    set(limit({...view,x:view.x+dx*W/view.z/6,y:view.y+dy*H/view.z/6},frame));
   }else return;
   e.preventDefault();
  });
  const legend=el('div',null,{class:'gw-legend'});
  legend.append(el('span',t('Bespielt','Played'),{class:'gw-legend-played'}),el('span',t('Offen','Not played'),{class:'gw-legend-unplayed'}),el('span',t('⚑ Golfplatz','⚑ Course')));
  const tip=el('p',t('Zoomen & verschieben','Pinch & drag'),{class:'gw-tip'});
  const picker=el('div',null,{class:'gw-picker'}),dropdown=el('select',null,{id:'gtRegionSelect'});
  dropdown.append(el('option',germany?t('Bundesland auswählen …','Choose a state …'):t('Land oder Gebiet auswählen …','Choose a country or territory …'),{value:''}));
  const sources=[...geo.map(r=>({id:r.id,label:r[locale]})),...standalone];
  for(const played of [true,false]){
   const list=sources.filter(r=>scope.has(r.id)===played).sort((a,b)=>a.label.localeCompare(b.label,locale));
   if(!list.length)continue;
   const group=el('optgroup',null,{label:played?t('Bespielt','Played'):t('Noch nicht bespielt','Not yet played')});
   for(const r of list)group.append(el('option',r.label,{value:r.id}));
   dropdown.append(group);
  }
  function selectRegion(id,focus=false){
   pickRegion(id);
   const r=byId.get(id),z=Math.max(2.5,view.z);
   if(focus&&r?.xy.every(Number.isFinite))set(limit({z,x:r.xy[0]-W/z/2,y:r.xy[1]-H/z/2},frame));
  }
  dropdown.onchange=()=>selectRegion(dropdown.value,true);
  picker.append(el('label',germany?t('Bundesland','State'):t('Land oder Gebiet','Country or territory'),{for:'gtRegionSelect'}),dropdown);
  if(ctx.onMissing){
   const missing=button(t('Fehlende Kartenangaben','Missing map details'),e=>ctx.onMissing(e.currentTarget),{id:'gw-missing-entry',class:'secondary'});
   picker.append(missing);
  }
  const credits=el('div',null,{class:'gw-credits'});
  const ne=el('a','Natural Earth',{href:'./golf-travel-map-sources.html',target:'_blank',rel:'noopener'});
  credits.append(ne);
  if(pins.some(p=>p.source))credits.append(' · ',el('a','© OpenStreetMap contributors · ODbL',{href:'./golf-travel-map-sources.html#world-pins',target:'_blank',rel:'noopener'}));
  const count=el('div',null,{class:'gt-atlas-count'});
  count.append(el('strong',played+' / '+geo.length),el('span',germany?t('Bundesländer bespielt','States played'):t('Kartenregionen bespielt','Map regions played')),el('span',new Intl.NumberFormat(locale,{style:'percent',maximumFractionDigits:1}).format(played/Math.max(1,geo.length)),{class:'gt-atlas-percent'}));
  const atlas=el('div',null,{class:'gt-atlas-card'});atlas.append(head,viewport,pinChoices,count,legend,tip);
  if(world&&(catalogAPI?.mapPoints||wishes)){
   const control=el('div',null,{class:'gw-picker'});
   control.append(mode,catalogNotice,catalogCredit);catalogNotice.hidden=true;catalogCredit.hidden=true;
   head.after(control);
  }
  root.append(atlas,picker,ctx.detail,credits);
  host.replaceChildren(root);
  pickRegion(standalone.some(r=>r.id===ctx.selected)||byId.has(ctx.selected)?ctx.selected:'');set(view);
  if(typeof ResizeObserver==='function'){
   const resize=new ResizeObserver(()=>{if(!canvas.isConnected){resize.disconnect();return;}set(view);});
   resize.observe(canvas);
  }
  return {root,canvas,selectRegion,snapshot:()=>({view:{...view},selectedPin,mode:mode.value,hidePins:canvas.classList.contains('gw-hide-pins')}),restore:saved=>{
   if(!saved)return;
   set(limit(saved.view,frame));
   canvas.classList.toggle('gw-hide-pins',!!saved.hidePins);
   flags.setAttribute('aria-pressed',String(!saved.hidePins));
   if(saved.mode&&saved.mode!==mode.value&&[...mode.options].some(x=>x.value===saved.mode)){mode.value=saved.mode;void switchCatalog();}
   const pin=pins.find(p=>p.course.key===saved.selectedPin&&mode.value==='personal');
   if(pin)openPin(pin);
  }};
 }
 return {project,mapFrame,geometry,point,explicit,locations,coverageFor,groups,move,limit,isoFlag,nearbyCourses,clusterCatalog,catalogLocations,mount};
});
