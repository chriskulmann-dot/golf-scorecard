(()=>{
  'use strict';
  const G=window.GolfbagGPS, OSM=window.GolfbagOSM, store=window.GolfbagGPSStore, unitKey='golfbag-gps-unit-v1';
  const T=(de,en)=>document.documentElement.lang==='en'?en:de;
  const E=(tag,s)=>{const n=document.createElement(tag);if(s!=null)n.textContent=s;return n;};
  const button=(label,fn)=>{const n=E('button',label);n.type='button';n.className='secondary';n.onclick=fn;return n;};
  const line=(s)=>{const n=E('p',s);n.className='muted';return n;};
  const coordLabel=k=>({
    front:T('Grünanfang','Front'),middle:T('Grünmitte','Center'),back:T('Grünende','Back'),
    tee:T('Abschlag','Tee'),bunker:T('Bunkerpunkt','Bunker point'),water:T('Wasserpunkt','Water point')
  })[k];
  function get(k,f){try{return JSON.parse(localStorage.getItem(k))??f;}catch{return f;}}
  function set(k,v){localStorage.setItem(k,JSON.stringify(v));}
  const catalog=window.GolfbagGPSCatalog||[];
  const records=()=>store.records();
  const importedKey=k=>typeof k==='string'&&/^osm-(?:way|relation)-[1-9]\d{0,15}$/.test(k);
  const clubKey=c=>importedKey(c?.osmKey)?c.osmKey:catalog.includes(c)?c.key:G.catalogMatch(c,catalog)||G.key(c,canonical(c));
  const unit=()=>get(unitKey,'m')==='yd'?'yd':'m';
  const knownCourses=()=>[...data.courses,...data.archive.map(r=>r.c),data.round?.c].filter(c=>c?.name);
  function readRecord(c,all){
    const key=clubKey(c);
    if(all[key])return all[key];
    if(importedKey(key))return {};
    if(!key.startsWith('course:')){
      // Preserve manually mapped points from the earlier GPS pilot's per-course keys.
      const manual={},survey={};
      for(const oldCourse of [...knownCourses(),c].filter(x=>clubKey(x)===key)){
        const old=all[G.legacyKey(oldCourse,canonical(oldCourse))];
        for(const [h,p] of Object.entries(old?.manual||{}))manual[h]={...manual[h],...p};
        for(const [h,p] of Object.entries(old?.survey||{}))survey[h]={...survey[h],...p};
      }
      return {manual,...(Object.keys(survey).length?{survey}:{})};
    }
    return {};
  }
  function record(c){return readRecord(c,records());}
  async function write(c,fn){
    try{return await store.save(all=>{
      const k=clubKey(c),next=fn(readRecord(c,all));
      const copies={...all};
      if(next)copies[k]=next;else delete copies[k];
      return copies;
    });}catch{
      alert(T('GPS-Daten konnten nicht gespeichert werden. Der bisherige Stand bleibt erhalten.','Could not save GPS data. Your previously saved data remains unchanged.'));
      return false;
    }
  }
  const mapPath=k=>({'la-estancia-do':'gps-la-estancia-do.json','golfpark-leipzig':'gps-golfpark-leipzig.json'})[k]??null;
  const originalMapPath=mapPath;
  const packagePath=k=>originalMapPath(k)||(catalog.some(e=>e.key===k)?'gps-'+k+'.json':null);
  function attribution(map){
    const p=line(''); const a=E('a',map.attribution+' · ODbL');a.href=map.license;a.target='_blank';a.rel='noopener';
    const src=E('a',T('OSM-Objekt','OSM feature'));src.href=map.source;src.target='_blank';src.rel='noopener';
    const download=E('a',T('Geodaten (JSON)','Map data (JSON)'));
    download.href=(packagePath(map.key)||'gps-'+map.key+'.json');download.download=(packagePath(map.key)||'gps-'+map.key+'.json');
    download.addEventListener('click',e=>{
      e.preventDefault(); // Works with the exact stored ODbL package even while offline.
      const url=URL.createObjectURL(new Blob([JSON.stringify(map)],{type:'application/json'}));
      const link=E('a');link.href=url;link.download=(packagePath(map.key)||'gps-'+map.key+'.json');
      document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
    });
    p.append(a,' · ',src,' · ',download);return p;
  }
  const management=E('details');management.id='gpsManagement';management.className='setup-group';management.dataset.gpsOwn='1';
  document.getElementById('geoMaintenance').after(management);
  let selected=get('golfbag-survey-resume',{})?.key||'';
  function courseChoices(){
    const choices=new Map();
    for(const c of [G.leipzigCourse,...catalog,...knownCourses()])choices.set(clubKey(c),c);
    for(const [key,r] of Object.entries(records())){
      if(importedKey(key)&&(r.map||personalHoles(r).length||Object.keys(r.hazards||{}).length))
        choices.set(key,{osmKey:key,name:r.map?.name||r.label||key,country:r.map?.country||'',place:r.map?.place||''});
    }
    return choices;
  }
  function courseName(k,c){
    if(importedKey(k))return c.name+' · '+[c.country,'OSM'].filter(Boolean).join(' · ');
    return catalog.find(e=>e.key===k)?.name||(k==='golfpark-leipzig'?'GolfPark Leipzig · '+T('Meisterschaftsplatz','Championship'):c.name);
  }
  const personalHoles=r=>[...new Set([...Object.keys(r.manual||{}),...Object.keys(r.survey||{})])];
  function mappedHoles(r){
    const keys=[...new Set([...Object.keys(r.map?.holes||{}),...personalHoles(r),...Object.keys(r.hazards||{})])];
    return keys.filter(n=>{
      const h=G.courseHole(r,n);
      return r.hazards?.[n]?.some(x=>x.observations.length)||Object.keys(r.survey?.[n]||{}).length||G.fields.some(k=>G.point(h[k]))||G.route(h.line)||['greens','tees','fairways','bunkers','waters'].some(k=>h[k]?.length);
    }).sort((a,b)=>a-b);
  }
  function manager(){
    const choices=courseChoices();
    management.replaceChildren(E('summary',T('📍 GPS-Karten offline','📍 Offline GPS maps')));
    const picker=E('select');picker.id='gpsCourse';picker.setAttribute('aria-label',T('GPS-Golfplatz wählen','Select GPS course'));
    for(const [k,c] of [...choices].sort((a,b)=>a[1].name.localeCompare(b[1].name))){
      const r=record(c),mark=r.map||personalHoles(r).length||Object.keys(r.hazards||{}).length?' ✓':'';
      const name=courseName(k,c);
      const o=E('option',name+mark);o.value=k;picker.append(o);
    }
    if(choices.has(selected))picker.value=selected;
    else if(choices.has('golfpark-leipzig'))picker.value='golfpark-leipzig';
    selected=picker.value;
    const c=choices.get(selected);
    picker.onchange=()=>{selected=picker.value;manager();};
    const launch=button(T('GPS-Simulation öffnen','Open GPS simulation'),()=>open(c,1,courseLength(c),true));
    launch.id='gpsOpenSimulation';
    management.append(picker,launch);
    if(!c)return;
    const r=record(c),k=clubKey(c),path=packagePath(k),length=courseLength(c);
    const ready=new Set([...personalHoles(r),...Object.keys(r.hazards||{}).filter(n=>r.hazards[n].some(x=>x.observations.length))]).size, mapped=Object.keys(r.map?.holes||{}).length;
    const targets=Array.from({length},(_,i)=>G.courseHole(r,i+1)).filter(h=>['front','middle','back'].every(field=>G.point(h[field]))).length;
    const status=line(T('Offline-Karte: ','Offline map: ')+(r.map?T('gespeichert','saved'):T('nicht gespeichert','not saved'))+
      ' · '+targets+'/'+length+' '+T('Bahnen mit allen drei Grünpunkten','holes with all three green targets')+
      ' · '+ready+' '+T('Bahnen mit eigenen Punkten','holes with personal points'));
    status.id='gpsAvailability';status.setAttribute('aria-live','polite');management.append(status);
    if(path){
      const action=button(r.map?T('GPS-Karte aktualisieren','Update GPS map'):T('GPS-Karte herunterladen','Download GPS map'),async()=>{
        action.disabled=true;
        status.textContent=T('Karte wird geladen …','Downloading map …');
        try{
          // Exclude the service worker's immutable shell cache when explicitly refreshing.
          const url=new URL(path,document.baseURI);url.searchParams.set('__connection_check','gps-map-v1');
          const res=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout?AbortSignal.timeout(12000):undefined});
          if(!res.ok)throw Error('HTTP');
          const p=await res.json();
          if(!G.pack(p,k))throw Error('Invalid GPS data');
          if(await write(c,old=>({...old,map:p})))manager();
          else action.disabled=false;
        }catch{status.textContent=T('Download fehlgeschlagen. Gespeicherte Daten bleiben erhalten.','Download failed. Saved data remains available.');action.disabled=false;}
      });
      management.append(action);
      if(k==='la-estancia-do'&&!mapped)management.append(line(T('OpenStreetMap zeigt hier nur eine bestätigte Platzfläche. Nummerierte Bahnen und Grünziele fehlen.','OpenStreetMap only provides a confirmed course area here. Numbered holes and green targets are missing.')));
      if(catalog.some(e=>e.key===k))management.append(line(T('Grünziele aus OSM-Geometrien berechnet. Keine Fahnenposition.','Green targets calculated from OSM geometry. Not pin positions.')));
      if(k==='golfpark-leipzig')management.append(line(T('18 Bahnen des Meisterschaftsplatzes. Grünpunkte aus OSM-Geometrien berechnet; Abschläge und Hindernisse soweit kartiert.','18 Championship holes. Green targets computed from OSM geometry; mapped tees and hazards only.')));
    }else if(importedKey(k))management.append(line(T('Separater OSM-Import. Deine vorhandenen Karten und Scorecards bleiben getrennt.', 'Separate OSM import. Your existing maps and scorecards stay separate.')));
    else management.append(line(T('Für diesen Platz gibt es noch kein geprüftes Kartenpaket. Eigene Punkte kannst du trotzdem erfassen.','No verified map package is available for this course. You can still save your own points.')));
    management.append(button(T('Golfplatz vermessen','Survey a course'),()=>openSurvey(c)));
    if(r.map){
      management.append(button(T('Heruntergeladene Karte löschen','Delete downloaded map'),async()=>{
        if(!confirm(T('Nur die Karte löschen? Deine eigenen GPS-Punkte bleiben erhalten.','Delete the map only? Your personal GPS points will be kept.')))return;
        if(await write(c,({map,...old})=>({...old,...(importedKey(k)?{label:old.label||c.name}:{})})))manager();
      }),attribution(r.map));
    }
  }
  management.addEventListener('toggle',()=>{if(management.open)manager();});

  const courseLength=c=>importedKey(clubKey(c))?
    Math.max(1,Math.min(18,Number(record(c).map?.osmSummary?.expected)||0),...mappedHoles(record(c)).map(Number)):
    catalog.find(e=>e.key===clubKey(c))?.pars?.length||(c?.pars?.length===9?9:18);
  const style=E('style');
  style.textContent=`
  .gps-button{width:auto;max-width:100%;margin:4px 0;padding:8px 13px}
  .gps-dialog{width:min(94vw,32rem);max-width:94vw;max-height:90vh;max-height:90dvh;overflow:auto;box-sizing:border-box;
  padding:14px;border:1px solid #bccbd4;border-radius:16px;background:#f3f8f8;color:#10243a}
  .gps-dialog::backdrop{background:#10243ab8}.gps-dialog h2{margin:0}
  .gps-readings,.gps-controls{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin:8px 0}
  .gps-controls{grid-template-columns:repeat(2,minmax(0,1fr));align-items:center}
  .gps-reading{text-align:center;background:white;border-radius:9px;padding:8px 3px;overflow-wrap:anywhere}
  .gps-reading strong{display:block;font-size:1.3rem}
  .gps-plot{display:block;width:100%;max-height:37vh;max-height:37dvh;background:#e4efec;border-radius:10px}
  .gps-dialog label,.gps-dialog input{min-width:0;max-width:100%;box-sizing:border-box}
  .gps-shot{padding:9px;background:#fff;border-radius:10px;margin:8px 0}
  .gps-shot h3,.gps-shot p{margin:4px 0}
  .gps-shot .gps-controls{margin:5px 0}
  .gps-shot output{display:block;font-weight:750}
  .gps-round-tabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;
    padding:4px;margin:0 0 9px;border-radius:12px;background:#e4eff0;border:1px solid #d7e6e8}
  .gps-round-tabs button{min-width:0;min-height:44px;margin:0;padding:8px 6px;width:100%;border-radius:8px;
    background:transparent;color:#274659;box-shadow:none;font-weight:650}
  .gps-round-tabs button[aria-pressed=true]{background:#10243a;color:white}
  #round .gps-inline{position:static;box-sizing:border-box;width:auto;max-width:none;max-height:none;overflow:visible;
    margin:0;padding:10px;border-color:#d7e6e8;background:#f3f8f8}
  .gps-inline h2{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
  .gps-inline .gps-course-label{font-weight:750;color:#10243a;margin:0 0 6px;overflow-wrap:anywhere}
  .gps-inline .gps-mode button{min-height:40px;margin:0;padding:5px;font-size:.88rem;border-radius:9px;
    border:1px solid #cbdcde;background:#e4eff0;color:#274659;box-shadow:none}
  .gps-inline .gps-mode button[aria-pressed=true]{background:#124f44;color:#fff;border-color:#124f44}
  .gps-inline .gps-shot .gps-controls{grid-template-columns:minmax(0,1fr) auto}
  .gps-inline .gps-shot .gps-controls:has(#gpsShotCancel[hidden]){grid-template-columns:minmax(0,1fr)}
  .gps-inline #gpsShotCancel{background:#edf4f7;color:#29485b;font-size:.85rem;padding:6px 9px;box-shadow:none}
  .gps-inline .gps-reading:nth-child(2){background:#dff0e6}
  .gps-inline .gps-reading:nth-child(2) strong{color:#124f44}
  .gps-inline .gps-readings small{font-size:clamp(.65rem,2.8vw,.8rem)}
  .gps-inline .gps-readings strong{font-size:clamp(1.1rem,5vw,1.65rem)}
  .gps-inline .gps-map-details{margin:8px 0}
  .gps-inline .gps-map-details summary{padding:8px 0;color:#174353;font-weight:650}
  #round.gps-distance-open > :is(#printRound,#finishRound,#cancelRound,.round-type-controls){display:none!important}
  .gps-survey-page{width:min(100%,45rem);max-width:100%;height:100%;max-height:100%;border:0;border-radius:0;overscroll-behavior:contain;
    padding:0 max(14px,env(safe-area-inset-right)) max(20px,env(safe-area-inset-bottom)) max(14px,env(safe-area-inset-left))}
  .gps-survey-page > header,.gps-topbar{position:sticky;top:0;z-index:3;display:flex;align-items:center;gap:10px;justify-content:space-between;background:#f3f8f8;padding:9px 0}
  .gps-survey-page > header{padding-top:max(9px,env(safe-area-inset-top))}
  .gps-survey-page h2,.gps-topbar h2{font-size:clamp(1.12rem,4.5vw,1.55rem)}
  .gps-survey-page button,.gps-survey-page select,.gps-aim button,.gps-aim select{min-height:48px}
  .gps-survey-page button,.gps-survey-page select,.gps-survey-page input{box-sizing:border-box;max-width:100%;overflow-wrap:anywhere}
  .gps-survey-page input,.gps-survey-page select{display:block;margin:6px 0}
  .gps-survey-page .gps-survey-primary{width:100%;min-height:56px;background:#006879;color:#fff;font-weight:750}
  .gps-survey-nav,.gps-survey-tiles{display:grid;gap:8px;align-items:center}
  .gps-survey-nav{grid-template-columns:minmax(0,1fr) minmax(0,1.35fr) minmax(0,1fr);margin:8px 0}
  .gps-survey-nav button{width:100%;padding:6px;line-height:1.15}
  .gps-survey-nav button[aria-pressed=true],.gps-aim button[aria-pressed=true]{background:#124f44;color:white}
  .gps-survey-tiles{grid-template-columns:repeat(2,minmax(0,1fr));align-items:stretch}
  .gps-survey-tiles button{display:grid;align-content:start;gap:9px;text-align:left;margin:0;padding:13px;min-height:110px;min-width:0;
    color:#10243a;background:#fff;border:1px solid #cbdcde;border-radius:14px}
  .gps-survey-tiles span{font-size:1.4rem;color:#006879}
  .gps-survey-progress{display:grid;gap:3px;padding:11px;background:#e1eff0;border-radius:12px;font-size:.92rem}
  #gpsSurveyAccuracy,#gpsSurveyStatus{margin:8px 0} #gpsSurveyStatus:empty{display:none}
  .gps-survey-page details{padding:8px;margin:8px 0;background:#fff;border:1px solid #ccdfe0;border-radius:10px}
  .gps-survey-page summary{padding:7px 2px;font-weight:700}
  .gps-survey-page .gps-observation button{margin:3px}
  .gps-aim article{margin:8px 0;padding:9px;border:1px solid #ccdfe0;border-radius:12px;background:white}
  .gps-aim h4{margin:4px 0 8px}.gps-aim output{display:block;margin:6px 0}
  .gps-carry-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}
  .gps-carry-metrics > div{background:#e9f2f3;border-radius:8px;padding:7px}
  .gps-carry-metrics strong{display:block}
  .gps-survey-selects{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin:5px 0}
  .gps-survey-selects select:only-child{grid-column:1/-1}
  .gps-dialog summary{cursor:pointer}.gps-dialog button{min-height:42px}
  .gps-dialog [hidden]{display:none!important}
  .gps-dialog .gps-mode{margin-top:8px}
  .gps-dialog .gps-mode [aria-pressed=true]{background:#124f44;color:white}
  .gps-sim-banner{position:sticky;top:0;z-index:1;padding:8px;margin:8px 0;border-radius:9px;
    background:#ffd478;color:#322000;font-weight:800;text-align:center;letter-spacing:.08em}
  .gps-dialog .gps-range{display:block;width:100%;padding:4px 0}
  .gps-plot.gps-interactive{cursor:crosshair;touch-action:manipulation}
  #gpsOsmForm label{display:block;font-weight:600;margin-top:6px} #gpsOsmForm input{width:100%;box-sizing:border-box}
  .gps-osm-result{margin-top:5px;overflow-wrap:anywhere}
  .gps-dialog select{min-width:0;width:100%;text-overflow:ellipsis}
  .gps-hazards ol{margin:6px 0;padding-inline-start:25px}
  @media print{.gps-button,.gps-dialog,.gps-round-tabs,.gps-round-distance{display:none!important}#round.gps-distance-open #roundBody[hidden]{display:block!important}}`;
  document.head.append(style);
  let dialog,watch=null,last=null,error='',expiry,session=0;
  const css={greens:'#38a475',tees:'#556b2f',fairways:'#bddbc6',bunkers:'#e6b56c',waters:'#398bb7',areas:'#b1d3bd',
    front:'#157552',middle:'#064b3d',back:'#239974',tee:'#566e21',bunker:'#a05c18',water:'#156495'};
  function svgNode(tag,attrs){const e=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e;}
  function plot(host,h,map,pos,onPick,simulated=!!onPick,heading=null){
    host.replaceChildren();
    const measured=(h.measuredHazards||[]).filter(x=>x.observations.length);
    const hasHole=measured.length||h.surveyHazards?.length||G.fields.some(k=>G.point(h[k]))||h.line||['greens','tees','fairways','bunkers','waters'].some(k=>h[k]?.length);
    if(!hasHole&&!map?.areas?.length)return;
    const layers=hasHole?['fairways','greens','tees','bunkers','waters'].flatMap(k=>(h[k]||[]).map(p=>[k,p])):
      map.areas.map(a=>['areas',a]);
    const points=[
      ...G.fields.filter(k=>G.point(h[k])).map(k=>[k,h[k],coordLabel(k)]),
      ...(h.surveyHazards||[]).map(x=>[x.key.split(':')[0],x.point,surveyLabel(x.key)])
    ];
    const path=h.line||[], coords=[...layers.flatMap(x=>x[1]),...points.map(x=>x[1]),...path,...measured.flatMap(x=>x.observations.map(o=>o.point))];
    if(!coords.length)return;
    const p0=coords[0],lng=Math.cos(p0[0]*Math.PI/180), lonDelta=p=>((p[1]-p0[1]+540)%360-180)*lng;
    let loX=Infinity,hiX=-Infinity,loY=Infinity,hiY=-Infinity;
    for(const p of coords){const x=lonDelta(p),y=p[0]-p0[0];loX=Math.min(loX,x);hiX=Math.max(hiX,x);loY=Math.min(loY,y);hiY=Math.max(hiY,y);}
    const midX=(loX+hiX)/2,midY=(loY+hiY)/2;
    const scale=200/Math.max(hiX-loX,hiY-loY,0.00024);
    const toXY=p=>[120+(lonDelta(p)-midX)*scale,120-(p[0]-p0[0]-midY)*scale];
    const svg=svgNode('svg',{viewBox:'0 0 240 240',class:'gps-plot',role:'img','aria-label':hasHole?
      T('Kartierte Merkmale dieser Bahn, Norden oben','Mapped features on this hole, north up'):
      T('Kartierte Platzfläche, keine Bahnzuordnung','Mapped course area, not assigned to a hole')});
    const hazardIds={bunkers:0,waters:0}, labels=[];
    for(const [k,p] of layers){
      const polygon=svgNode('polygon',{points:p.map(v=>toXY(v).join(',')).join(' '),fill:css[k],stroke:'#48695d','stroke-width':'.7'});
      if(onPick&&k in hazardIds){
        const label=(k==='bunkers'?'B':'W')+(++hazardIds[k]);
        const title=svgNode('title',{});title.textContent=label;polygon.append(title);
        const xy=p.map(toXY);
        const x=xy.reduce((a,v)=>a+v[0],0)/xy.length,y=xy.reduce((a,v)=>a+v[1],0)/xy.length;
        const tag=svgNode('text',{x,y,'text-anchor':'middle',fill:'#10243a',stroke:'#fff','stroke-width':'2','paint-order':'stroke','font-size':'8','pointer-events':'none'});
        tag.textContent=label;labels.push(tag);
      }
      svg.append(polygon);
    }
    svg.append(...labels);
    if(path.length)svg.append(svgNode('polyline',{points:path.map(v=>toXY(v).join(',')).join(' '),stroke:'#305b48','stroke-width':'2',fill:'none','stroke-dasharray':'5 3'}));
    for(const [k,p,label] of points){
      const [cx,cy]=toXY(p),dot=svgNode('circle',{cx,cy,r:k==='middle'?5:3.5,fill:css[k],stroke:'#fff','stroke-width':'1'});
      const title=svgNode('title',{});title.textContent=label;dot.append(title);svg.append(dot);
    }
    for(const h of measured){
      const points=h.observations.map(o=>toXY(o.point)), color=hazardColor(h.type);
      const element=svgNode(h.shape==='area'?'polygon':'polyline',{points:points.map(p=>p.join(',')).join(' '),stroke:color,'stroke-width':2,
        fill:h.shape==='area'?color:'none','fill-opacity':.27,'stroke-dasharray':h.shape==='draft'?'3 3':'none'});
      const title=svgNode('title',{});title.textContent=h.name||hazardLabel(h.type);element.append(title);svg.append(element);
      if(h.shape==='draft')for(const [cx,cy] of points)svg.append(svgNode('circle',{cx,cy,r:2.5,fill:color}));
    }
    const aimLine=svgNode('line',{stroke:'#823c12','stroke-dasharray':'5 3','stroke-width':1.8,'pointer-events':'none'});
    svg.append(aimLine);
    const marker=svgNode('circle',{r:simulated?6.5:5,fill:simulated?'#99205c':'#125adb',stroke:'#fff','stroke-width':simulated?2.5:1.5,'pointer-events':'none'});
    marker.dataset.gpsPlayer=simulated?'simulated':'live';
    const markerTitle=svgNode('title',{});markerTitle.textContent=simulated?T('Virtuelle Position','Virtual position'):T('Deine Position','Your location');
    marker.append(markerTitle);svg.append(marker);
    const move=(p,angle)=>{
      const [cx,cy]=p?toXY(p):[-1,-1];
      const visible=cx>=0&&cy>=0&&cx<=240&&cy<=240;
      marker.setAttribute('visibility',visible?'visible':'hidden');
      if(visible){marker.setAttribute('cx',cx);marker.setAttribute('cy',cy);}
      const end=p&&Number.isFinite(angle)?G.aimPoint(p,angle,1000):null;
      aimLine.setAttribute('visibility',end?'visible':'hidden');
      if(end){const [ex,ey]=toXY(end); for(const [k,v] of Object.entries({x1:cx,y1:cy,x2:ex,y2:ey}))aimLine.setAttribute(k,v);}
    };
    move(pos,heading);
    if(onPick&&hasHole){
      svg.classList.add('gps-interactive');
      svg.addEventListener('click',e=>{
        const screen=svg.getScreenCTM();
        if(!screen||Math.abs(lng)<1e-8)return;
        const pixel=svg.createSVGPoint();pixel.x=e.clientX;pixel.y=e.clientY;
        const p=pixel.matrixTransform(screen.inverse());
        if(p.x<0||p.y<0||p.x>240||p.y>240)return;
        const location=[p0[0]+midY+(120-p.y)/scale,G.wrapLon(p0[1]+(midX+(p.x-120)/scale)/lng)];
        if(G.point(location))onPick(location);
      });
    }
    const n=svgNode('text',{x:226,y:17,'text-anchor':'middle',fill:'#10243a','font-size':11});n.textContent='N';svg.append(n);
    host.append(svg,line(hasHole?
      T('Dunkelgrün: Grün · Hellgrün: Fairway · Oliv: Abschlag · Sand: Bunker · Hellblau: Wasser','Dark green: green · Pale green: fairway · Olive: tee · Sand: bunker · Light blue: water')+' · '+
      (simulated?T('Magenta: virtuelle Position','Magenta: virtual position'):T('Blauer Punkt: du','Blue dot: you')):
      T('Nur kartierte Platzfläche, keine Bahnskizze.','Mapped course area only, not a hole diagram.')));
    return move;
  }
  const greenLabel=k=>({main:T('Hauptgrün','Main green'),left:T('Grün links','Left green'),
    right:T('Grün rechts','Right green'),alternate:T('Alternativgrün','Alternative green')})[k];
  const teeLabel=k=>({white:T('Weiß','White'),yellow:T('Gelb','Yellow'),red:T('Rot','Red'),blue:T('Blau','Blue'),
    black:T('Schwarz','Black'),green:T('Grün','Green'),gold:T('Gold','Gold'),silver:T('Silber','Silver'),
    orange:T('Orange','Orange'),purple:T('Violett','Purple')})[k];
  function surveyLabel(slot){
    const [kind,key,field]=slot.split(':');
    if(kind==='green')return greenLabel(key)+' · '+coordLabel(field);
    if(kind==='tee')return T('Abschlag: ','Tee: ')+teeLabel(key);
    return (kind==='bunker'?T('Bunker','Bunker'):T('Wasserhindernis','Water hazard'))+' '+key;
  }
  const sourceLabel=s=>s==='gps'?T('Selbst vermessen (GPS)','Self-surveyed (GPS)'):T('Manuell eingetragen','Manually entered');
  function stop(){
    session++;
    if(watch!==null){navigator.geolocation?.clearWatch(watch);watch=null;}
    clearTimeout(expiry);last=null;error='';
  }
  const hazardLabel=k=>({
    ravine:T('Schlucht','Ravine'),water:T('Wasserhindernis','Water hazard'),bunker:T('Bunker','Bunker'),
    boundary:T('Ausgrenze','Out of bounds'),other:T('Sonstiges Hindernis','Other hazard')
  })[k];
  const hazardColor=k=>({ravine:'#864846',water:'#1478a2',bunker:'#a46318',boundary:'#a82e34',other:'#694b8c'})[k];
  let surveyPage=null;
  function openSurvey(c,preferred){
    if(!c)return;
    if(dialog?.open){dialog.close();stop();}
    if(surveyPage?.open)surveyPage.close();
    const opener=document.activeElement;
    const root=E('dialog');root.id='gpsSurveyPage';root.className='gps-dialog gps-survey-page';root.setAttribute('aria-labelledby','gpsSurveyTitle');
    const heading=E('h2',T('Golfplatz vermessen','Survey a course'));heading.id='gpsSurveyTitle';
    const toolbar=E('header'), inner=E('div');toolbar.append(heading,button(T('Schließen','Close'),()=>root.close()));
    const choices=courseChoices();choices.set(clubKey(c),c);
    const chooser=E('select');chooser.id='gpsSurveyCourse';
    const selector=(n,label,entries)=>{
      n.setAttribute('aria-label',label);
      for(const [id,name] of entries){const opt=E('option',name);opt.value=id;n.append(opt);}
      return n;
    };
    selector(chooser,T('Golfplatz','Course'),[...choices].sort((a,b)=>courseName(a[0],a[1]).localeCompare(courseName(b[0],b[1]))).map(([key,x])=>[key,courseName(key,x)]));
    chooser.value=clubKey(c);selected=chooser.value;
    const holePick=E('select');holePick.id='gpsSurveyHole';
    const nav=E('div');nav.className='gps-survey-nav';
    const prev=button(T('‹ Bahn','‹ Hole'),()=>changeHole(hole-1)),next=button(T('Bahn ›','Hole ›'),()=>changeHole(hole+1));
    nav.append(prev,holePick,next);
    const accuracy=E('p');accuracy.id='gpsSurveyAccuracy';const progress=E('div');progress.className='gps-survey-progress';
    const status=E('p');status.id='gpsSurveyStatus';status.setAttribute('role','status');
    const accuracyRow=E('div');accuracyRow.className='gps-controls';const changeUnits=button(unit(),()=>{
      try{set(unitKey,unit()==='m'?'yd':'m');}catch{} changeUnits.textContent=unit();render();
    });changeUnits.setAttribute('aria-label',T('Meter oder Yards umschalten','Toggle metres or yards'));
    accuracyRow.append(accuracy,changeUnits);
    root.append(toolbar,chooser,nav,accuracyRow,progress,status,inner);document.body.append(root);surveyPage=root;
    let course=c,hole=1,category='',slot='',hazard='',openObservation='',busy=false,epoch=0,fix=null,expiryTimer;
    const teeProgress=T('Abschlag','Tee'),greenProgress=T('Grün','Green'),hazardProgress=T('Umriss','Outline');
    const holeStatus=(r,n)=>{
      const slots=r.survey?.[n]||{}, legacy=r.manual?.[n]||{};
      const greens=G.dualGuava(course,n)?['left','right']:['main'];
      const green=greens.every(g=>G.fields.slice(0,3).every(f=>slots['green:'+g+':'+f]||g==='main'&&legacy[f]));
      const tee=G.teeColors.some(t=>slots['tee:'+t])||!!legacy.tee;
      const shapes=r.hazards?.[n]||[],complete=shapes.filter(x=>x.shape!=='draft').length;
      const started=!!(Object.keys(slots).length||Object.keys(legacy).length||shapes.length);
      return {green,tee,complete,started,shapes};
    };
    const count=()=>courseLength(course);
    const labelMode=x=>x==='area'?T('Fläche','Area'):x==='line'?T('Linie','Line'):T('Entwurf','Draft');
    const msg=s=>{status.textContent=s;};
    function updateAccuracy(){
      accuracy.textContent=T('GPS-Genauigkeit: ','GPS accuracy: ')+(fix?'±'+G.convert(fix.accuracy,unit())+' '+unit()+' · '+T('letzte Messung','latest fix'):'–');
    }
    function changeHole(n){
      if(busy||n<1||n>count())return;
      const changed=hole!==n;
      hole=n;holePick.value=String(n);
      if(changed){epoch++;hazard='';slot='';openObservation='';msg('');}
      try{set('golfbag-survey-resume',{key:clubKey(course),hole});}catch{}
      render();
    }
    function fillHoles(initial){
      holePick.replaceChildren();selector(holePick,T('Bahn','Hole'),Array.from({length:count()},(_,i)=>[i+1,T('Bahn ','Hole ')+(i+1)]));
      hole=0;changeHole(Math.max(1,Math.min(count(),Number(initial)||1)));
    }
    chooser.onchange=()=>{
      if(busy)return;
      selected=chooser.value;course=choices.get(selected);epoch++;hazard='';slot='';openObservation='';category='';msg('');
      const resume=get('golfbag-survey-resume',{});fillHoles(resume.key===chooser.value?resume.hole:1);
    };
    holePick.onchange=()=>changeHole(Number(holePick.value));
    function barrier(v){busy=v;chooser.disabled=holePick.disabled=v;prev.disabled=v||hole===1;next.disabled=v||hole===count();inner.inert=v;}
    async function persist(change,success){
      if(busy||!root.open)return;
      barrier(true);
      const ok=await write(course,change);
      if(!root.open)return;
      barrier(false);
      if(ok){
        if(management.open)manager();
        msg(success??T('Lokal gespeichert.','Saved on this device.'));render();
      }else msg(T('Nicht gespeichert. Bitte erneut versuchen.','Not saved. Please try again.'));
    }
    function measure(action){
      if(busy||!root.open)return;
      if(!navigator.geolocation?.getCurrentPosition){msg(T('Standort nicht verfügbar.','Location unavailable.'));return;}
      barrier(true);
      msg(T('GPS wird erfasst. Bleib kurz stehen.','Getting a GPS fix. Hold still briefly.'));
      const token=++epoch,start=Date.now();
      const finish=()=>{
        if(!root.open||token!==epoch)return false;
        barrier(false);return true;
      };
      try{navigator.geolocation.getCurrentPosition(p=>{
        if(!finish())return;
        const m=G.shotFix(p,start);fix=G.capture(p);
        clearTimeout(expiryTimer);if(fix)expiryTimer=setTimeout(()=>{fix=null;updateAccuracy();},30000);
        updateAccuracy();
        if(!m.fix){msg(m.error==='coarse'?T('Zu ungenau. Warte auf ±20 m oder besser.','Low accuracy. Wait for ±20 m or better.'):T('Kein frischer GPS-Punkt.','No fresh GPS fix.'));return;}
        action({point:m.fix.point,source:'gps',accuracy:m.fix.accuracy,at:new Date(m.fix.time).toISOString()});
      },e=>{if(finish())msg(e.code===1?T('Standort für diese Website freigeben.','Allow location for this site.'):T('Kein GPS-Empfang. Versuche es im Freien.','No GPS fix. Try outdoors.'));},
      {enableHighAccuracy:true,maximumAge:0,timeout:12000});}
      catch{if(finish())msg(T('Standort nicht verfügbar.','Location unavailable.'));}
    }
    function changePoint(kind,key,obs){
      const n=hole;
      return persist(old=>{
        if(kind==='survey')return G.surveyUpdate(old,n,key,obs);
        const manual={...old.manual},row={...manual[n]};
        if(obs)row[key]=obs.point;else delete row[key];
        if(Object.keys(row).length)manual[n]=row;else delete manual[n];
        return {...old,manual};
      });
    }
    const manualObs=point=>({point,source:'manual',accuracy:null,at:new Date().toISOString()});
    const detail=obs=>sourceLabel(obs.source)+(obs.accuracy==null?'':' · ±'+G.convert(obs.accuracy,unit())+' '+unit());
    function editObservation(title,obs,save,erase,actions=[]){
      const box=E('details');box.className='gps-observation';box.open=openObservation===title;
      box.ontoggle=()=>{if(box.open)openObservation=title;else if(openObservation===title)openObservation='';};
      box.append(E('summary',title+' · '+detail(obs)));
      const input=E('input');input.value=obs.point.join(', ');input.setAttribute('aria-label',T('Koordinaten: Breite, Länge','Coordinates: latitude, longitude'));
      box.append(input,button(T('Koordinaten speichern','Save coordinates'),()=>{
        const p=G.coordinate(input.value);if(!p){msg(T('Ungültige Koordinaten.','Invalid coordinates.'));return;}
        save(manualObs(p));
      }),button(T('Punkt neu messen','Measure point again'),()=>measure(save)),...actions,
      button(T('Punkt löschen','Delete point'),()=>{if(confirm(T('Diesen eigenen Punkt löschen?','Delete this personal point?')))erase();}));
      return box;
    }
    function pointPanel(r){
      const dual=G.dualGuava(course,hole);
      const available=G.surveySlots.filter(k=>category==='green'?k.startsWith('green:')&&(!dual||/^green:(left|right):/.test(k)):k.startsWith('tee:'));
      if(!available.includes(slot))slot=category==='green'?(dual?'green:left:middle':'green:main:middle'):available[0];
      const target=selector(E('select'),T('Messpunkt','Survey point'),available.map(k=>[k,surveyLabel(k)]));
      target.id='gpsSurveyTarget';target.value=slot;target.onchange=()=>{slot=target.value;openObservation='';msg('');render();};
      const obs=r.survey?.[hole]?.[slot];
      const capture=button(T('GPS-Punkt speichern','Save GPS point'),()=>{
        if(obs&&!confirm(T('Diesen Punkt neu messen und ersetzen?','Measure again and replace this point?')))return;
        measure(o=>changePoint('survey',slot,o));
      });
      capture.id='gpsSurveyCapture';capture.className='gps-survey-primary';
      inner.append(target,capture);
      if(obs)inner.append(editObservation(surveyLabel(slot),obs,o=>changePoint('survey',slot,o),()=>changePoint('survey',slot,null)));
      else{
        const manual=E('details');manual.append(E('summary',T('Koordinaten eingeben','Enter coordinates')));
        const f=E('input');f.placeholder=T('Breite, Länge','Latitude, longitude');f.setAttribute('aria-label',f.placeholder);
        manual.append(f,button(T('Koordinaten speichern','Save coordinates'),()=>{const p=G.coordinate(f.value);if(p)changePoint('survey',slot,manualObs(p));else msg(T('Ungültige Koordinaten.','Invalid coordinates.'));}));
        inner.append(manual);
      }
    }
    function editLegacy(r){
      const survey=r.survey?.[hole]||{},legacy=r.manual?.[hole]||{};
      const entries=[...Object.entries(survey).map(([k,v])=>['survey',k,v]),...Object.entries(legacy).map(([k,p])=>['manual',k,manualObs(p)])];
      if(!entries.length&&!(r.hazards?.[hole]||[]).length)inner.append(line(T('Für diese Bahn sind noch keine eigenen Punkte gespeichert.','No personal points saved on this hole yet.')));
      for(const [kind,k,o] of entries){
        const label=kind==='survey'?surveyLabel(k):coordLabel(k)+' · '+T('bisheriger Punkt','legacy point');
        inner.append(editObservation(label,o,v=>changePoint(kind,k,v),()=>changePoint(kind,k,null)));
      }
      for(const h of r.hazards?.[hole]||[])inner.append(button(h.name||hazardLabel(h.type),()=>{category='hazard';hazard=h.id;render();}));
    }
    function hazardPanel(r){
      const shapes=r.hazards?.[hole]||[], item=shapes.find(x=>x.id===hazard);
      const n=hole;
      const storeHazard=(id,value)=>persist(old=>G.hazardUpdate(old,n,id,value),value===null?T('Hindernis gelöscht.','Hazard deleted.'):null);
      if(!item){
        if(shapes.length)for(const h of shapes)inner.append(button((h.name||hazardLabel(h.type))+' · '+labelMode(h.shape)+' · '+h.observations.length,()=>{hazard=h.id;msg('');render();}));
        const type=selector(E('select'),T('Hindernisart','Hazard type'),G.hazardTypes.map(k=>[k,hazardLabel(k)]));
        const add=button(T('Hindernis anlegen','Add hazard'),()=>{
          hazard=crypto.randomUUID();storeHazard(hazard,{id:hazard,type:type.value,name:'',shape:'draft',observations:[]});
        });add.className='gps-survey-primary';
        inner.append(type,add);
        return;
      }
      const name=E('input');name.value=item.name;name.maxLength=80;name.placeholder=T('Name (optional)','Name (optional)');name.setAttribute('aria-label',name.placeholder);
      const type=selector(E('select'),T('Hindernisart','Hazard type'),G.hazardTypes.map(k=>[k,hazardLabel(k)]));type.value=item.type;
      inner.append(button(T('‹ Alle Hindernisse','‹ All hazards'),()=>{hazard='';openObservation='';msg('');render();}));
      inner.append(E('h3',(item.name||hazardLabel(item.type))+' · '+labelMode(item.shape)));
      const details=E('details');details.append(E('summary',T('Name oder Art ändern','Change name or type')),name,type,
        button(T('Übernehmen','Apply'),()=>storeHazard(item.id,{...item,name:name.value.trim(),type:type.value})));
      inner.append(details);
      const obs=item.observations,readPoints=rows=>rows.map(o=>o.point);
      const applyPoints=observations=>{
        const shape=item.shape==='area'&&!G.areaReady(readPoints(observations))||item.shape==='line'&&observations.length<2?'draft':item.shape;
        return storeHazard(item.id,{...item,observations,shape});
      };
      const sketch=E('div');plot(sketch,{measuredHazards:[item]},null,null,null);inner.append(sketch);
      const add=button(T('GPS-Punkt hinzufügen','Add GPS point'),()=>measure(o=>applyPoints([...obs,o])));add.className='gps-survey-primary';
      add.id='gpsHazardCapture';inner.append(add);
      inner.append(line(T('Punkte der Reihe nach an der Kante erfassen. Für eine Fläche einmal rundherum messen, ohne den Startpunkt doppelt zu speichern.','Capture points in order along the edge. For an area, go around the perimeter without recording the first point twice.')));
      const shapesEditor=E('div');shapesEditor.className='gps-survey-nav';
      for(const k of ['draft','line','area']){
        const choice=button(labelMode(k),()=>storeHazard(item.id,{...item,shape:k}));
        choice.disabled=k==='line'&&obs.length<2||k==='area'&&!G.areaReady(readPoints(obs));
        choice.setAttribute('aria-pressed',String(item.shape===k));shapesEditor.append(choice);
      }
      inner.append(shapesEditor);
      if(item.shape!=='area')inner.append(line(T('Carry gibt es erst mit einer geschlossenen, gültigen Fläche.','Carry requires a valid closed area.')));
      const controls=E('details');controls.append(E('summary',T('Messpunkte bearbeiten','Edit survey points')+' · '+obs.length));
      controls.open=!!openObservation;
      function replaceAt(i,o){applyPoints(obs.map((p,j)=>i===j?o:p));}
      function shift(i,d){const a=[...obs];[a[i],a[i+d]]=[a[i+d],a[i]];applyPoints(a);}
      obs.forEach((o,i)=>{
        const moveUp=button(T('In Reihenfolge nach oben','Move earlier'),()=>shift(i,-1));moveUp.disabled=i===0;
        const moveDown=button(T('In Reihenfolge nach unten','Move later'),()=>shift(i,1));moveDown.disabled=i===obs.length-1;
        const insert=button(T('GPS-Punkt hiernach einfügen','Insert GPS point after this'),()=>measure(p=>applyPoints([...obs.slice(0,i+1),p,...obs.slice(i+1)])));
        controls.append(editObservation(T('Punkt ','Point ')+(i+1),o,v=>replaceAt(i,v),()=>applyPoints(obs.filter((_,j)=>j!==i)),[insert,moveUp,moveDown]));
      });
      inner.append(controls,button(T('Hindernis löschen','Delete hazard'),()=>{if(confirm(T('Hindernis und alle zugehörigen Punkte löschen?','Delete this hazard and all its points?'))){hazard='';storeHazard(item.id,null);}}));
    }
    function render(){
      if(!root.open)return;
      const r=record(course),p=holeStatus(r,hole);
      prev.disabled=hole===1;next.disabled=hole===count();updateAccuracy();
      const all=Array.from({length:count()},(_,i)=>holeStatus(r,i+1));
      const started=all.filter(x=>x.started).length,ready=all.filter(x=>x.green&&x.tee).length;
      progress.replaceChildren(E('strong',T('Bahn ','Hole ')+hole+' · '+[greenProgress+' '+(p.green?'✓':'–'),teeProgress+' '+(p.tee?'✓':'–'),hazardProgress+' '+p.complete].join(' · ')),
        E('span',T('Platz: ','Course: ')+started+'/'+count()+' '+T('Bahnen begonnen · ','holes started · ')+ready+' '+T('mit Grün & Abschlag','with green & tee')));
      inner.replaceChildren();
      const entries=[['green','⛳',T('Grün vermessen','Survey greens')],['tee','🚩',T('Abschläge vermessen','Survey tees')],
        ['hazard','◩',T('Hindernisse vermessen','Survey hazards')],['edit','✎',T('Messpunkte anzeigen und bearbeiten','View and edit points')]];
      if(!category){
        const grid=E('div');grid.className='gps-survey-tiles';
        for(const [key,icon,label] of entries){const tile=button('',()=>{category=key;slot='';hazard='';openObservation='';msg('');render();inner.querySelector('button')?.focus();});
          tile.append(E('span',icon),E('strong',label));grid.append(tile);}
        inner.append(grid);
      }else{
        inner.append(button(T('‹ Vermessungsübersicht','‹ Survey overview'),()=>{category='';msg('');render();inner.querySelector('button')?.focus();}),E('h3',entries.find(e=>e[0]===category)[2]));
        if(category==='hazard')hazardPanel(r);else if(category==='edit')editLegacy(r);else pointPanel(r);
      }
    }
    root.addEventListener('close',()=>{epoch++;clearTimeout(expiryTimer);root.remove();if(surveyPage===root)surveyPage=null;if(management.open)manager();if(opener?.isConnected)opener.focus();else if(management.open)document.getElementById('gpsCourse')?.focus();});
    root.showModal();
    const resume=get('golfbag-survey-resume',{});fillHoles(preferred||(resume.key===clubKey(course)?resume.hole:1));
  }
  function open(c,hole,count,startSim=false,inline=null){
    if(dialog?.open){dialog.close();dialog.remove();stop();}
    dialog=E('dialog');const modal=dialog;dialog.className=inline?'gps-dialog gps-inline':'gps-dialog';dialog.dataset.gpsOwn='1';
    const title=E('h2',T('GPS-Entfernung','GPS distance'));title.id='gpsTitle';modal.setAttribute('aria-labelledby',title.id);
    const initialKey=clubKey(c),course=E('p',courseName(initialKey,c));
    course.className='gps-course-label';
    let liveCourse=c;
    const liveChoices=new Map([[initialKey,c],...[...courseChoices()].filter(([key,x])=>key!==initialKey&&mappedHoles(record(x)).length)]);
    const livePicker=E('select');livePicker.id='gpsLiveCourse';livePicker.setAttribute('aria-label',T('Karte für Live-GPS','Map for live GPS'));
    for(const [key,x] of liveChoices){
      const opt=E('option',courseName(key,x));opt.value=key;livePicker.append(opt);
    }
    livePicker.value=initialKey;
    const controls=E('div');controls.className='gps-controls';
    const holes=E('select');holes.setAttribute('aria-label',T('GPS-Bahn','GPS hole'));holes.id='gpsHole';
    let sim=false,virtual=null,track=null,simRecord=null,simChoices=new Map(),liveHole=String(hole),moveMarker=null;
    function fillHoles(numbers,selected){
      holes.replaceChildren(...numbers.map(n=>{
        const o=E('option',T('Bahn ','Hole ')+n);o.value=n;return o;
      }));
      if(numbers.includes(String(selected)))holes.value=selected;
      holes.disabled=!numbers.length;
    }
    function fillLive(preferred){
      const key=clubKey(liveCourse);
      const choices=key===initialKey&&inline?.numbers?inline.numbers:
        importedKey(key)?mappedHoles(record(liveCourse)):
        Array.from({length:key===initialKey?count:courseLength(liveCourse)},(_,i)=>String(i+1));
      fillHoles(choices,preferred);
    }
    fillLive(hole);
    const modes=E('div');modes.className='gps-controls gps-mode';
    const liveMode=button(T('Live-GPS','Live GPS'),()=>switchMode(false));
    const simMode=button(T('GPS-Simulation','GPS simulation'),()=>switchMode(true));
    modes.append(liveMode,simMode);
    const banner=E('p','SIMULATION');banner.className='gps-sim-banner';banner.hidden=true;
    const simPicker=E('select');simPicker.id='gpsSimCourse';
    simPicker.setAttribute('aria-label',T('Golfplatz für die Simulation','Simulation course'));simPicker.hidden=true;
    const simControls=E('div');simControls.hidden=true;
    const tee=button(T('Auf den Abschlag setzen','Set position on tee'),()=>{
      if(sim)setVirtual(G.teePosition(simHole()));
    });
    tee.id='gpsSimTee';
    const rangeLabel=E('label',T('Entlang der Spiellinie','Along the line of play'));rangeLabel.htmlFor='gpsSimRange';
    const slider=E('input');slider.id='gpsSimRange';slider.type='range';
    slider.min='0';slider.max='100';slider.step='1';slider.className='gps-range';slider.defaultValue='0';
    slider.oninput=()=>{if(sim&&track)setVirtual(G.along(track,Number(slider.value)/100),false);};
    const simHint=line('');simHint.id='gpsSimHint';
    const hazards=E('details');hazards.className='gps-hazards';hazards.id='gpsSimHazards';hazards.hidden=true;
    const hazardList=E('div');
    hazards.append(E('summary',T('Entfernungen zu Hindernissen','Distances to hazards')),hazardList);
    simControls.append(tee,rangeLabel,slider,simHint);
    const greenByHole=new Map(),teeByHole=new Map();
    const variantBar=E('div');variantBar.className='gps-survey-selects';
    const greenPicker=E('select');greenPicker.id='gpsGreenVariant';greenPicker.setAttribute('aria-label',T('Grün auswählen','Select green'));
    const teePicker=E('select');teePicker.id='gpsTeeColor';teePicker.setAttribute('aria-label',T('Vermessenen Abschlag auswählen','Select surveyed tee'));
    const variantKey=()=> (sim?simPicker.value:clubKey(liveCourse))+':'+holes.value;
    const variantCourse=()=>sim?simChoices.get(simPicker.value)?.course:liveCourse;
    const greenFor=()=>greenByHole.get(variantKey())??(G.dualGuava(variantCourse(),holes.value)?'':'main');
    const teeFor=()=>teeByHole.get(variantKey())||'';
    const fromRecord=r=>({...G.courseHole(r,holes.value,greenFor(),teeFor()),measuredHazards:r?.hazards?.[holes.value]||[]});
    function optionsFor(select,entries,selected){
      const signature=JSON.stringify(entries);
      if(select.dataset.options!==signature){
        select.dataset.options=signature;
        select.replaceChildren(...entries.map(([value,label])=>{const opt=E('option',label);opt.value=value;return opt;}));
      }
      if(select.value!==selected&&entries.some(([key])=>key===selected))select.value=selected;
    }
    function refreshVariants(r){
      const v=G.surveyOptions(r,holes.value),dual=G.dualGuava(variantCourse(),holes.value);
      const modes=dual?['left','right']:['main',...v.greens.filter(x=>x!=='main')];
      if(modes.length>1){
        optionsFor(greenPicker,[...(dual?[['',T('Grün wählen (Bahn 13)','Choose green (hole 13)')]]:[]),
          ...modes.map(k=>[k,greenLabel(k)])],greenFor());
        if(!greenPicker.isConnected)variantBar.prepend(greenPicker);
      }else greenPicker.remove();
      if(v.tees.length){
        optionsFor(teePicker,[['',T('Standard-Abschlag','Default tee')],...v.tees.map(k=>[k,T('Abschlag: ','Tee: ')+teeLabel(k)])],teeFor());
        if(!teePicker.isConnected)variantBar.append(teePicker);
      }else teePicker.remove();
      variantBar.hidden=!variantBar.childElementCount;
    }
    greenPicker.onchange=()=>{greenByHole.set(variantKey(),greenPicker.value);if(sim)resetSimHole();else repaint();};
    teePicker.onchange=()=>{teeByHole.set(variantKey(),teePicker.value);if(sim)resetSimHole();else repaint();};
    const units=button('',()=>{try{set(unitKey,unit()==='m'?'yd':'m');}catch{} repaint();});units.id='gpsUnits';
    controls.append(holes,units);
    const values=E('div');values.className='gps-readings';values.id='gpsReadings';
    const note=line('');note.id='gpsStatus';note.setAttribute('aria-live','polite');
    const diagram=E('div');const attributionHost=E('div');
    const mapDetails=E('details');mapDetails.className='gps-map-details';
    mapDetails.append(E('summary',T('Bahnskizze & Kartenquelle','Hole map & source')),diagram,attributionHost);
    const geo=button(T('Standort starten','Start location'),()=>{
      if(sim||!modal.open)return;
      if(watch!==null){stop();repaint();return;}
      if(!navigator.geolocation){error=T('Standort ist in diesem Browser nicht verfügbar.','Location is unavailable in this browser.');repaint();return;}
      const token=++session;
      try{
        watch=navigator.geolocation.watchPosition(p=>{
          if(session!==token||!modal.open||sim)return;
          last=G.capture(p);error=last?'':T('GPS-Position nicht aktuell.','GPS fix is out of date.');
          clearTimeout(expiry);
          if(last)expiry=setTimeout(()=>{last=null;error=T('GPS-Position nicht aktuell.','GPS fix is out of date.');repaint();},Math.max(0,last.time+30000-Date.now()));
          repaint();
        },e=>{
          if(session!==token||!modal.open||sim)return;
          const message=e.code===1?T('Standort nicht freigegeben. Prüfe die Standortberechtigung.','Location denied. Check the site’s location permission.'):
            T('Kein frischer GPS-Empfang. Versuche es im Freien.','No fresh GPS fix. Try outdoors.');
          if(e.code===1)stop();else{clearTimeout(expiry);last=null;}
          error=message;repaint();
        },{enableHighAccuracy:true,maximumAge:0,timeout:16000});
      }catch{stop();error=T('Der Standort konnte nicht gestartet werden.','Location could not start.');}
      repaint();
    });
    const shots=E('section');shots.className='gps-shot';shots.id='gpsShot';
    const shotHeading=E('h3',T('Schlagweite','Shot distance'));shotHeading.id='gpsShotTitle';
    shots.setAttribute('aria-labelledby',shotHeading.id);
    const shotStatus=line('');shotStatus.id='gpsShotStatus';shotStatus.setAttribute('role','status');
    const shotResult=E('output');shotResult.id='gpsShotResult';
    const shotControls=E('div');shotControls.className='gps-controls';
    // Coordinates live only in this open GPS view, never in club history or backups.
    let shotStart=null,shotLast=null;
    let shotMessage='',shotRequest=0,locatingShot=false,shotTimer,clubResult=null,clubTarget=null,clubShotOwner=null;
    const currentOwner=()=>data.profile?.id;
    const caddie=window.GolfbagClubsCaddie?.create({simulated:()=>sim,unit,currentOwner});
    const measure=button('',measureShot);measure.id='gpsShotMeasure';
    const cancelShot=button('',()=>{
      const measuring=shotStart||locatingShot;
      invalidateShot();
      if(measuring)shotStart=null;else shotLast=clubResult=null;
      paintShot();
    });
    cancelShot.id='gpsShotCancel';
    shotControls.append(measure,cancelShot);
    shots.append(shotHeading,shotControls,shotStatus,shotResult);
    if(caddie)shots.append(caddie.host);
    function invalidateShot(){
      shotRequest++;clearTimeout(shotTimer);locatingShot=false;shotMessage='';
    }
    function paintShot(){
      const u=unit();
      shots.hidden=sim;
      measure.disabled=sim||locatingShot;
      measure.textContent=shotStart?T('Hier liegt der Ball','Ball is here'):T('Schlag messen','Measure shot');
      cancelShot.hidden=!shotStart&&!shotLast&&!locatingShot;
      cancelShot.textContent=shotStart||locatingShot?T('Abbrechen','Cancel'):T('Ergebnis löschen','Clear result');
      shotStatus.textContent=shotMessage||(shotStart?
        T('Startpunkt erfasst. Tippe wieder, wenn du am Ball bist.','Start recorded. Tap again when you reach the ball.'):
        T('Am Ball starten. Gemessen wird die Luftlinie, nicht dein Laufweg.','Start at the ball. Measures straight-line distance, not your route.'));
      caddie?.paint(clubResult,clubTarget);
      shotResult.textContent=shotLast?
        T('Letzter Schlag: ca. ','Last shot: about ')+G.convert(shotLast.distance,u)+' '+u+
          ' · GPS ±'+G.convert(shotLast.startAccuracy,u)+' / ±'+G.convert(shotLast.endAccuracy,u)+' '+u:'';
    }
    function measureShot(){
      if(sim||!modal.open||locatingShot)return;
      if(!navigator.geolocation?.getCurrentPosition){
        shotMessage=T('Auf diesem Gerät ist kein Standort verfügbar.','Location is unavailable on this device.');
        paintShot();return;
      }
      const requestedAt=Date.now(),token=++shotRequest;
      locatingShot=true;
      shotMessage=T('GPS-Punkt wird erfasst. Bleib kurz stehen.','Getting a GPS point. Hold still for a moment.');
      paintShot();
      const active=()=>locatingShot&&token===shotRequest&&modal.open&&!sim;
      const finish=message=>{
        if(!active())return;
        locatingShot=false;clearTimeout(shotTimer);shotMessage=message;paintShot();
      };
      const noFix=()=>T('Kein frischer GPS-Punkt. Bleib kurz stehen und versuche es erneut.','No fresh GPS point. Hold still and try again.');
      shotTimer=setTimeout(()=>finish(noFix()),16000);
      try{
        navigator.geolocation.getCurrentPosition(position=>{
          if(!active())return;
          const current=G.shotFix(position,requestedAt);
          if(!current.fix){
            finish(current.error==='coarse'?
              T('GPS zu ungenau. Warte auf ±20 m oder besser und versuche es erneut.','GPS not accurate enough. Wait for ±20 m or better and try again.'):noFix());
            return;
          }
          if(!shotStart){
            shotStart=current.fix;
            clubShotOwner=currentOwner();
            finish('');
            return;
          }
          const result=G.shotDistance(shotStart,current.fix);
          if(!result){finish(noFix());return;}
          shotLast=result;shotStart=null;
          clubResult=clubShotOwner&&clubShotOwner===currentOwner()?result:null;
          finish('');
        },error=>finish(error.code===1?
          T('Standort nicht freigegeben. Erlaube den Standort für die App und versuche es erneut.','Location denied. Allow location for the app and try again.'):noFix()),
        {enableHighAccuracy:true,maximumAge:0,timeout:12000});
      }catch{finish(noFix());}
    }
    const close=button(T('Schließen','Close'),()=>{stop();modal.close();});
    const simHole=()=>fromRecord(simRecord);
    function loadSimCourse(preferred){
      simRecord=simChoices.get(simPicker.value)?.record||null;
      fillHoles(mappedHoles(simRecord||{}),preferred);
      resetSimHole();
    }
    function resetSimHole(){
      const h=simHole();
      track=G.route(h.line);
      virtual=G.teePosition(h)||G.along(track,0);
      slider.value=String(Math.round(G.progress(track,virtual)*100));
      hazards.open=false;
      repaint();
    }
    function chooseLive(key,preferred){
      const chosen=liveChoices.get(key);
      if(!chosen)return;
      liveCourse=chosen;
      livePicker.value=key;
      course.textContent=courseName(key,chosen);
      liveHole=String(preferred);
    }
    function switchMode(next){
      if(sim===next)return;
      invalidateShot();
      clubResult=shotStart=clubShotOwner=null;
      stop();
      if(next)liveHole=holes.value;
      else if(simChoices.has(simPicker.value))chooseLive(simPicker.value,holes.value);
      sim=next;
      mapDetails.open=next;
      virtual=null;track=null;simRecord=null;moveMarker=null;
      if(next){
        simChoices=new Map([...courseChoices()].flatMap(([k,x])=>{
          const r=record(x);
          return mappedHoles(r).length?[[k,{name:courseName(k,x),record:r,course:x}]]:[];
        }));
        const options=[...simChoices].sort((a,b)=>a[1].name.localeCompare(b[1].name));
        simPicker.replaceChildren(...options.map(([k,x])=>{const o=E('option',x.name);o.value=k;return o;}));
        if(!options.length)simPicker.append(E('option',T('Keine Bahndaten gespeichert','No hole data saved')));
        const key=clubKey(liveCourse);
        if(simChoices.has(key))simPicker.value=key;
        else if(options.length){
          const placeholder=E('option',T('Platz für die Simulation wählen','Choose a course for simulation'));
          placeholder.value='';placeholder.disabled=true;simPicker.prepend(placeholder);simPicker.value='';
        }
        loadSimCourse(simPicker.value===key?liveHole:'1');
      }else{
        simChoices.clear();
        simPicker.replaceChildren();
        slider.value='0';
        fillLive(liveHole);
        repaint();
      }
    }
    livePicker.onchange=()=>{
      if(sim)return;
      invalidateShot();clubResult=shotStart=clubShotOwner=null;
      stop();
      const key=livePicker.value,chosen=liveChoices.get(key);
      if(!chosen)return;
      chooseLive(key,key===initialKey?hole:(mappedHoles(record(chosen))[0]||1));
      fillLive(liveHole);repaint();
    };
    simPicker.onchange=()=>{if(sim)loadSimCourse('1');};
    function setVirtual(p,sync=true){
      if(!sim||!G.point(p))return;
      virtual=p.slice();
      if(sync)slider.value=String(Math.round(G.progress(track,virtual)*100));
      repaint(true);
    }
    const aimPanel=E('section');aimPanel.className='gps-aim';aimPanel.id='gpsHazardAim';
    const aimMode=selectorForAim(), aimSlider=E('input');
    aimSlider.type='range';aimSlider.min='-180';aimSlider.max='180';aimSlider.value='0';aimSlider.className='gps-range';
    aimSlider.setAttribute('aria-label',T('Ziellinie in Grad','Aim direction in degrees'));
    const aimValue=E('output');const stats=E('div');
    const pickAim=button(T('Ziellinie auf Karte wählen','Pick aim on map'),()=>{
      pickingAim=!pickingAim;
      pickAim.setAttribute('aria-pressed',String(pickingAim));
      if(pickingAim)mapDetails.open=true;
      repaint();
    });
    let aimTarget=null,pickingAim=false,aimKey='';
    function selectorForAim(){
      const n=E('select');n.setAttribute('aria-label',T('Spiellinie','Line of play'));
      for(const [v,l] of [['middle',T('Mitte','Center')],['left',T('Links (−15°)','Left (−15°)')],['right',T('Rechts (+15°)','Right (+15°)')],['custom',T('Freie Ziellinie','Custom aim')]]){
        const o=E('option',l);o.value=v;n.append(o);
      }
      return n;
    }
    aimPanel.append(aimMode,aimSlider,pickAim,aimValue,stats);hazards.append(aimPanel);
    aimMode.onchange=()=>repaint();
    aimSlider.oninput=()=>repaint(true);
    function aimFor(h,pos){
      const target=aimTarget||h.middle||(h.line?.length?h.line[h.line.length-1]:null);
      const base=G.bearing(pos,target);
      const offset=Number(aimSlider.value), selected=aimMode.value;
      const courseBearing=base===null?null:(base+({left:-15,right:15,middle:0}[selected]||0)+360)%360;
      const angle=selected==='custom'?((base??0)+offset+360)%360:courseBearing;
      return {base:base??(selected==='custom'?angle:null),angle,usesNorth:base===null};
    }
    const pointText=(n,u)=>n==null?'–':G.convert(n,u)+' '+u;
    function paintCarry(h,u,pos,aim){
      const entries=(h.measuredHazards||[]).filter(o=>o.observations.length);
      aimPanel.hidden=!entries.length;
      if(!entries.length)return;
      const hasArea=entries.some(o=>o.shape==='area');
      aimMode.hidden=!hasArea;aimSlider.hidden=!hasArea||aimMode.value!=='custom';
      pickAim.hidden=!hasArea||!G.point(pos);
      pickAim.textContent=pickingAim?T('Tippe auf dein Ziel','Tap your target'):T('Ziellinie auf Karte wählen','Pick aim on map');
      pickAim.setAttribute('aria-pressed',String(pickingAim));
      aimValue.textContent=!G.point(pos)?T('Aktuelle Position fehlt.','Current position unavailable.'):
        !hasArea?'':aim.angle===null?T('Keine bekannte Spielrichtung. Wähle eine freie Ziellinie.','No known playing direction. Choose a custom aim.'):
        T('Ziellinie: ','Aim: ')+Math.round(aim.angle)%360+'°'+(aimMode.value==='custom'?
          (aim.usesNorth?T(' ab Nord',' from north'):T(' · relativ zur Mitte',' · relative to center')):'');
      stats.replaceChildren();
      for(const item of entries){
        const points=item.observations.map(o=>o.point),range=G.hazardRange(pos,item.shape,points,aim.angle);
        const block=E('article');block.append(E('h4',item.name||hazardLabel(item.type)));
        const metrics=E('div');metrics.className='gps-carry-metrics';
        for(const [label,data] of [[T('Bis zur Kante','Nearest edge'),range.distance],[T('Bis auf Ziellinie','Near edge on aim line'),range.entry],[T('Carry bis dahinter','Carry to far edge'),range.carry],[T('Breite auf Ziellinie','Width on aim line'),range.width]]){
          const k=E('div');k.append(E('small',label),E('strong',pointText(data,u)));metrics.append(k);
        }
        if(item.shape==='draft')block.append(line(T('Unvollständig · Entwurf','Incomplete · Draft')));
        else if(item.shape==='line')block.append(metrics.firstElementChild,line(T('Linie ohne Fläche: kein Carry.','Line only: no carry.')));
        else{
          block.append(metrics);
          if(G.point(pos)&&aim.angle!==null&&range.carry===null)block.append(line(T('Ziellinie quert diese Fläche nicht.','The aim line does not cross this area.')));
          if(aim.base!==null){
            const comparison=[[-15,T('Links','Left')],[0,T('Mitte','Center')],[15,T('Rechts','Right')]];
            block.append(line(comparison.map(([deg,label])=>label+': '+pointText(G.hazardRange(pos,'area',points,aim.base+deg).carry,u)).join(' · ')));
          }
        }
        stats.append(block);
      }
      if(hasArea)stats.append(line(T('Links/rechts: ±15° zur Mitte. Carry ist die Luftlinie bis hinter die letzte Kante, ohne Höhenkorrektur oder Sicherheitszuschlag.','Left/right: ±15° from center. Carry is straight-line distance to the farthest exit, without elevation or safety margin.')));
    }
    hazards.ontoggle=()=>{if(modal.open&&hasMeasuredArea())repaint();};
    function hasMeasuredArea(){return fromRecord(sim?simRecord||{}:record(liveCourse)).measuredHazards.some(o=>o.shape==='area');}
    function paintHazards(h,u,pos){
      const list=E('ol');
      for(const [key,field,label] of [['bunkers','bunker',T('Bunker','Bunker')],['waters','water',T('Wasser','Water')]]){
        (h[key]||[]).forEach((polygon,i)=>{
          const distance=G.convert(G.polygonDistance(pos,polygon),u);
          list.append(E('li',label+' ('+(field==='bunker'?'B':'W')+(i+1)+'): '+(distance===null?'–':distance+' '+u)));
        });
        if(G.point(h[field])){
          const distance=G.convert(G.meters(pos,h[field]),u);
          list.append(E('li',coordLabel(field)+' ('+T('eigener Punkt','personal point')+'): '+(distance===null?'–':distance+' '+u)));
        }
      }
      for(const o of h.surveyHazards||[]){
        const distance=G.convert(G.meters(pos,o.point),u);
        list.append(E('li',surveyLabel(o.key)+' · '+sourceLabel(o.source)+': '+(distance===null?'–':distance+' '+u)));
      }
      hazardList.replaceChildren(list.childElementCount?list:h.measuredHazards.some(x=>x.observations.length)?E('div'):line(T('Keine Hindernisse für diese Bahn kartiert.','No hazards mapped for this hole.')));
    }
    function repaint(moveOnly=false){
      const u=unit(),r=sim?simRecord||{}:record(liveCourse),h=fromRecord(r);
      const current=!sim&&last&&Date.now()-last.time<=30000?last:null;
      const pos=sim?virtual:current?.point;
      clubTarget=!sim&&current?.accuracy<=12?G.meters(pos,h.middle):null;
      const key=variantKey();
      if(key!==aimKey){aimKey=key;aimMode.value='middle';aimTarget=null;pickingAim=false;aimSlider.value='0';}
      const aim=aimFor(h,pos),hasArea=h.measuredHazards.some(o=>o.shape==='area');
      const d=G.distances(pos,h,u);
      units.textContent=T('Einheit: ','Unit: ')+u;units.setAttribute('aria-label',T('Meter oder Yards umschalten','Toggle metres or yards'));
      values.replaceChildren(...Object.entries(d).map(([k,v])=>{
        const p=E('div');p.className='gps-reading';
        p.append(E('small',coordLabel(k)),E('strong',v===null?'–':v+' '+u));return p;
      }));
      if(!moveOnly){
        liveMode.setAttribute('aria-pressed',String(!sim));
        simMode.setAttribute('aria-pressed',String(sim));
        banner.hidden=simPicker.hidden=simControls.hidden=!sim;
        hazards.hidden=!h.measuredHazards.some(x=>x.observations.length)&&!h.surveyHazards?.length&&!h.bunkers?.length&&!h.waters?.length&&!G.point(h.bunker)&&!G.point(h.water);
        refreshVariants(r);
        {
          mapDetails.hidden=!r.map&&!h.measuredHazards.some(x=>x.observations.length)&&!h.surveyHazards?.length&&!G.fields.some(k=>G.point(h[k]));
        }
        geo.hidden=sim;
        course.hidden=sim||livePicker.options.length>1;
        livePicker.hidden=sim||livePicker.options.length<2;
        geo.disabled=sim;
        simPicker.disabled=!simChoices.size;
        slider.disabled=!track;
        tee.disabled=!G.teePosition(h);
        geo.textContent=watch!==null?T('Standort stoppen','Stop location'):T('Standort starten','Start location');
        simHint.textContent=sim&&!simRecord?
          (simChoices.size?T('Wähle oben eine heruntergeladene Karte.','Choose a downloaded map above.'):
            T('Lade zuerst eine Karte in der Golfplatzverwaltung herunter. Eine reine Platzumrandung reicht nicht.','Download a map in Course management first. A course boundary alone is not enough.')):
          [G.teePosition(h)?'':T('Kein Abschlagpunkt.','No tee point.'),track?'':T('Keine kartierte Spiellinie.','No mapped line of play.')].filter(Boolean).join(' ');
        attributionHost.replaceChildren(...(r.map?[attribution(r.map)]:[]));
      }
      note.textContent=sim?(virtual?T('Virtuelle Position. Keine Standortfreigabe nötig.','Virtual position. No location permission required.'):
        simRecord?T('Tippe auf die Bahnskizze oder nutze den Regler, falls vorhanden.','Tap the hole diagram or use the slider if available.'):''):
        error||(current?T('GPS-Genauigkeit: ±','GPS accuracy: ±')+G.convert(current.accuracy,u)+' '+u+
        (current.accuracy>20?' · '+T('Position ungenau.','Low accuracy.'):''):
        watch!==null?T('Warte auf Standort …','Waiting for location …'):T('Standort ist aus.','Location is off.'));
      if(G.dualGuava(variantCourse(),holes.value)&&!greenFor())
        note.textContent+=' '+T('Bahn 13: Wähle das gespielte Grün.','Hole 13: select the green in play.');
      if((!sim||simRecord)&&!['front','middle','back'].some(k=>G.point(h[k])))
        note.textContent+=' '+T('Keine Grünziele gespeichert.','No green targets saved.');
      const selectOnMap=(sim||hasArea)?p=>{
        if(pickingAim&&G.point(sim?virtual:last?.point)){aimTarget=p;aimMode.value='custom';aimSlider.value='0';pickingAim=false;repaint();}
        else if(sim)setVirtual(p);
      }:null;
      const heading=hasArea&&hazards.open?aim.angle:null;
      if(moveOnly)moveMarker?.(pos,heading);
      else moveMarker=plot(diagram,h,r.map,pos,selectOnMap,sim,heading);
      if(!hazards.hidden){paintHazards(h,u,pos);paintCarry(h,u,pos,aim);}
      paintShot();
    }
    holes.onchange=()=>{
      invalidateShot();clubResult=shotStart=clubShotOwner=null;
      const selectedMap=sim?simPicker.value:clubKey(liveCourse);
      if(selectedMap===initialKey)inline?.onHole(Number(holes.value));
      if(sim)resetSimHole();else repaint();
    };
    modal.addEventListener('close',()=>{
      invalidateShot();
      clubResult=shotStart=clubShotOwner=null;
      virtual=null;track=null;simRecord=null;simChoices.clear();moveMarker=null;
      if(dialog===modal){stop();dialog=null;}modal.remove();
    });
    if(inline){
      modal.append(title,course,modes,banner,livePicker,simPicker,controls,variantBar,values,note,geo,shots,mapDetails,simControls,hazards);
      inline.host.append(modal);modal.show();
    }else{
      const header=E('header');header.className='gps-topbar';header.append(title,close);
      modal.append(header,modes,banner,course,livePicker,simPicker,controls,variantBar,values,note,geo,shots,mapDetails,simControls,hazards);
      document.body.append(modal);modal.showModal();
    }
    if(startSim)switchMode(true);else repaint();
    return modal;
  }
  if(OSM){
    const lookup=E('details');lookup.className='setup-group';lookup.id='gpsOsmSearch';lookup.dataset.gpsOwn='1';
    management.after(lookup);
    function osmText(){
      const old=lookup.querySelector('form');
      const oldValues=old?[...old.querySelectorAll('input')].map(x=>x.value):[];
      const summary=E('summary',T('🌍 GPS-Karten in OpenStreetMap suchen','🌍 Find GPS maps in OpenStreetMap'));
      const form=E('form');form.id='gpsOsmForm';
      const status=line('');status.id='gpsOsmStatus';status.setAttribute('role','status');
      const output=E('div');output.id='gpsOsmOutput';
      const inputs=[
        ['name',T('Golfplatzname','Golf course name'),'GolfPark Leipzig'],
        ['place',T('Ort','Town or city'),'Leipzig'],
        ['country',T('Land oder Ländercode','Country or country code'),T('Deutschland oder DE','Germany or DE')]
      ].map(([key,label,example],i)=>{
        const field=E('label',label),input=E('input');input.type='search';input.name=key;input.id='gpsOsm-'+key;
        input.maxLength=100;input.placeholder=example;input.value=oldValues[i]||'';field.htmlFor=input.id;
        form.append(field,input);return input;
      });
      const submit=E('button',T('OSM-Suche starten','Search OSM'));submit.type='submit';submit.className='secondary';
      form.append(submit);
      function showError(e,stage='search'){
        const messages={
          short:T('Gib einen Platznamen, einen Ort oder ein Land ein.','Enter a course name, town or country.'),
          country:T('Land nicht erkannt. Nutze z. B. DE oder DO.','Country not recognized. Try DE or DO.'),
          wait:T('Der Dienst drosselt Anfragen. Versuche es später erneut.','The service is limiting requests. Try again later.'),
          offline:T('Keine Verbindung. Heruntergeladene Karten funktionieren offline.','No connection. Downloaded maps still work offline.'),
          timeout:T('Der Dienst hat nicht rechtzeitig geantwortet. Bitte später erneut versuchen.','The service timed out. Please try again later.'),
          'no-area':T('Keine eindeutige kartierte Platzfläche. Es wird keine Karte gespeichert.','No unambiguous mapped course area. No map will be saved.'),
          incomplete:T('Antwort begrenzt oder unvollständig. Keine Karte gespeichert.','The response was capped or incomplete. No map saved.')
        };
        status.textContent=Object.hasOwn(messages,e.message)?messages[e.message]:
          (stage==='search'?T('Die OSM-Ortssuche konnte nicht abgeschlossen werden. Das ist kein „Platz nicht gefunden“.','Could not complete the OSM place search. This does not mean the course was not found.'):
            stage==='reference'?T('Die mitgelieferte Vorschau konnte nicht geöffnet werden. Öffne die App einmal online neu.','Could not open the bundled preview. Reopen the app once while online.'):
            T('Die OSM-Bahndaten konnten nicht abgefragt werden. Gespeicherte Karten bleiben erhalten.','Could not retrieve OSM hole data. Saved maps are unchanged.'));
      }
      async function display(c,trigger,host,preserve=false){
        if(submit.disabled)return;
        submit.disabled=true;trigger.disabled=true;status.textContent=T('Kartierte Bahnen werden geprüft …','Checking mapped holes …');
        if(!preserve)host.replaceChildren();
        try{
          let map,box;
          if(c.bundle){
            const response=await fetch(packagePath(c.bundle));
            if(!response.ok)throw Error('network');
            map=await response.json();box=OSM.referenceBounds(c,map);
            if(!box||Object.keys(map.holes).length)throw Error('invalid');
          }else map=await OSM.preview(c);
          const x=map.osmSummary||{expected:null,numbered:0,complete:0,unassignedRoutes:0,ambiguous:[],
            greens:0,tees:0,fairways:0,bunkers:0,waters:0,assigned:{greens:0,tees:0,fairways:0,bunkers:0,waters:0}};
          status.textContent=c.bundle?T('Mitgelieferte OSM-Vorschau.','Bundled OSM preview.'):
            x.complete?T('Vorschau bereit.','Preview ready.'):T('Keine vollständigen Grünziele gefunden.','No complete green targets found.');
          const result=E('section');result.id='gpsOsmPreview';
          result.append(E('h3',map.name),line(c.place||c.country),attribution(map));
          if(c.bundle){
            result.append(line(T('Das ist der gespeicherte OSM-Ausschnitt, keine aktuelle Online-Abfrage.', 'This is the bundled OSM snapshot, not a live query.')));
            const refresh=button(T('Aktuellen OSM-Stand prüfen','Check current OSM data'),()=>
              display({...c,box,bundle:null},refresh,host,true));
            refresh.id='gpsOsmRefresh';result.append(refresh);
          }
          result.append(line(T('Eindeutig zugeordnete Bahnen: ','Unambiguous numbered holes: ')+x.numbered+(x.expected?' / '+x.expected:'')+' · '+
            T('Bahnen mit allen drei Grünzielen: ','Holes with all three green targets: ')+x.complete+
            (!x.expected?' · '+T('Gesamtzahl laut OSM unbekannt.','Total number not known from OSM.') : '')));
          const table=E('ul');
          for(const [k,de,en] of [['greens','Grüns','Greens'],['tees','Abschläge','Tees'],['fairways','Fairways','Fairways'],['bunkers','Bunker','Bunkers'],['waters','Wasserhindernisse','Water hazards']]){
            table.append(E('li',T(de,en)+': '+x[k]+' '+T('gefunden','found')+', '+x.assigned[k]+' '+T('zugeordnet','assigned')));
          }
          result.append(table,line(T('Nicht zugeordnete Spiellinien: ','Unassigned lines of play: ')+x.unassignedRoutes+
            (x.ambiguous.length?' · '+T('Mehrdeutige Bahnnummern: ','Ambiguous hole numbers: ')+x.ambiguous.join(', '):'')));
          const picture=E('div');const holePicker=E('select');holePicker.id='gpsOsmHole';
          holePicker.setAttribute('aria-label',T('Bahn für Vorschau','Preview hole'));
          for(const n of Object.keys(map.holes)){
            const h=map.holes[n],o=E('option',T('Bahn ','Hole ')+n+
              (h.middle?' ✓':' · '+T('Grünziele fehlen','green targets missing')));
            o.value=n;holePicker.append(o);
          }
          if(holePicker.options.length)result.append(holePicker);
          const paint=()=>plot(picture,map.holes[holePicker.value]||{},map);
          holePicker.onchange=paint;paint();result.append(picture);
          if(x.numbered){
            result.append(line(T('OSM-Daten können unvollständig sein. Prüfe Platz und Bahn vor der Nutzung. Die Karte ersetzt keine vorhandene Karte.', 'OSM data may be incomplete. Verify the course and hole before use. This map does not replace an existing map.')));
            const saved=()=>T('Karte bereits offline gespeichert','Map already saved offline');
            const download=button(records()[map.key]?.map?saved():T('OSM-Karte offline speichern','Save OSM map offline'),async()=>{
              if(download.disabled)return;
              download.disabled=true;
              try{
                await store.save(all=>{
                  const old=all[map.key]||{};
                  if(old.map)return all;
                  return {...all,[map.key]:{...old,map,label:map.name}};
                });
                selected=map.key;manager();download.textContent=saved();
                status.textContent=T('Karte gespeichert. Öffne sie in Live-GPS oder der Simulation.','Map saved. Open it in Live GPS or simulation.');
                if(!result.querySelector('#gpsOsmUse')){
                  const useMap=button(T('GPS-Simulation mit dieser Karte öffnen','Open this map in GPS simulation'),()=>{
                    const choice=courseChoices().get(map.key);
                    if(choice)open(choice,Number(Object.keys(map.holes)[0]),courseLength(choice),true);
                  });
                  useMap.id='gpsOsmUse';result.append(useMap);
                }
              }catch{status.textContent=T('GPS-Karte konnte nicht gespeichert werden.','Could not save the GPS map.');download.disabled=false;}
            });
            download.id='gpsOsmDownload';download.disabled=!!records()[map.key]?.map;result.append(download);
          }else result.append(line(T('Nur Platzfläche, keine sicher zugeordneten Bahnen. Kein Offline-Import möglich.','Course boundary only, no verified hole assignments. Cannot import offline.')));
          host.replaceChildren(result);
        }catch(e){showError(e,c.bundle?'reference':'geometry');}finally{if(host.isConnected){submit.disabled=false;trigger.disabled=false;}}
      }
      form.addEventListener('submit',async event=>{
        event.preventDefault();if(submit.disabled)return;
        const [name,place,country]=inputs.map(x=>x.value);
        const args={name,place,country};
        const reference=OSM.localReference(args);
        if(reference){
          const viewer=E('div'),inert=E('button');
          output.replaceChildren(viewer);
          await display(reference,inert,viewer);
          return;
        }
        submit.disabled=true;output.replaceChildren();status.textContent=T('Suche läuft …','Searching …');
        try{
          const found=await OSM.search(args);
          status.textContent=found.length?T('Wähle den passenden Platz.','Choose the matching course.'):
            T('Kein passender OSM-Treffer. Prüfe Schreibweise, Ort oder Land.','No matching OSM result. Check spelling, town or country.');
          const list=E('div'),viewer=E('div');
          for(const c of found){
            const item=E('div');
            const trigger=button(c.name,()=>display(c,trigger,viewer));
            trigger.classList.add('gps-osm-result');trigger.disabled=!c.box||c.type==='node';
            const link=E('a','OSM');link.href='https://www.openstreetmap.org/'+c.type+'/'+c.id;link.target='_blank';link.rel='noopener';
            const loc=line([c.place||c.country,trigger.disabled?T('Keine prüfbare Platzfläche','No verifiable course area'):''].filter(Boolean).join(' · '));
            loc.append(' · ',link);item.append(trigger,loc);list.append(item);
          }
          output.replaceChildren(list,viewer);
        }catch(e){showError(e);}finally{submit.disabled=false;}
      });
      const credit=line(T('Nur öffentliche Platznamen eingeben. Die Suche sendet diese an Photon; die Platzgeometrie kommt von Overpass. Keine Standortdaten werden gesendet. ','Enter public course names only. Search terms go to Photon; course geometry comes from Overpass. No device location is sent. '));
      for(const [name,url] of [['© OpenStreetMap contributors · ODbL','https://www.openstreetmap.org/copyright'],['Photon','https://github.com/komoot/photon'],['Overpass','https://ovp.dresel.systems/en/'],['Private.coffee','https://overpass.private.coffee/']]){
        const a=E('a',name);a.href=url;a.target='_blank';a.rel='noopener';credit.append(a,' ');
      }
      lookup.replaceChildren(summary,form,status,output,credit);
    }
    osmText();
    new MutationObserver(osmText).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  }
  const old=render;
  const roundSection=document.getElementById('round'), scoreBody=document.getElementById('roundBody');
  const tabs=E('div');tabs.id='gpsRoundTabs';tabs.className='gps-round-tabs';tabs.dataset.gpsOwn='1';
  tabs.setAttribute('role','group');
  const distanceBody=E('div');distanceBody.id='gpsRoundDistance';distanceBody.className='gps-round-distance';distanceBody.dataset.gpsOwn='1';
  tabs.hidden=distanceBody.hidden=true;
  (roundSection.querySelector(':scope > .round-type-controls')||scoreBody).before(tabs);
  scoreBody.after(distanceBody);
  let screenRound=null,distanceView=false,selectedPlayHole=null,embedded=null;
  const scoreTab=button('',()=>setRoundView(false));scoreTab.id='gpsScoreTab';scoreTab.setAttribute('aria-controls',scoreBody.id);
  const distanceTab=button('',()=>setRoundView(true));distanceTab.id='gpsRoundButton';distanceTab.setAttribute('aria-controls',distanceBody.id);
  tabs.append(scoreTab,distanceTab);
  function tabLabels(){
    tabs.setAttribute('aria-label',T('Bahnansicht','Hole view'));
    scoreTab.textContent='Score';
    distanceTab.textContent=T('Distanz','Distance');
  }
  tabLabels();
  function screenState(){
    scoreTab.setAttribute('aria-pressed',String(!distanceView));
    distanceTab.setAttribute('aria-pressed',String(distanceView));
    roundSection.classList.toggle('gps-distance-open',distanceView);
    scoreBody.hidden=distanceView;
    distanceBody.hidden=!distanceView;
  }
  function closeEmbedded(){
    if(embedded){
      embedded.close();embedded.remove();embedded=null;
      stop();
    }
    distanceBody.replaceChildren();
  }
  window.GolfbagPersonalGPS={has:(c,h)=>mappedHoles(record(c)).includes(String(h)),open:(c,h)=>{if(mappedHoles(record(c)).includes(String(h)))open(c,h,courseLength(c));}};
  const layoutOf=r=>window.GolfbagWHS.parts(r);
  const scoreIndex=(r,h)=>h-1-(r.scores?.length===9?layoutOf(r).offset:0);
  function displayedHole(r){
    const label=scoreBody.querySelector('.hole-head strong')?.textContent.match(/\d+/);
    const raw=Number.isInteger(r.flightHole)?r.flightHole:label?Number(label[0])-1:r.scores.findIndex(v=>v===''||v==null);
    const {n,offset}=layoutOf(r);
    const number=Math.max(0,raw)+1+(r.scores.length===9?offset:0);
    return Math.min(offset+n,Math.max(offset+1,number));
  }
  function setRoundView(next){
    if(next===distanceView||!screenRound?.c||roundSection.hidden)return;
    if(next){
      const r=screenRound,{n,offset}=layoutOf(r);
      const nums=Array.from({length:n===9?9:18},(_,i)=>String(i+offset+1));
      const initial=displayedHole(r);
      selectedPlayHole=null;
      distanceView=true;screenState();
      embedded=open(r.c,initial,nums.length,false,{host:distanceBody,numbers:nums,onHole:h=>{
        if(nums.includes(String(h)))selectedPlayHole=h;
      }});
    }else{
      closeEmbedded();distanceView=false;
      if(selectedPlayHole!=null&&screenRound===data.round&&!screenRound.flightCompleted){
        screenRound.flightHole=scoreIndex(screenRound,selectedPlayHole);
        persist();
        old();
      }
      selectedPlayHole=null;screenState();
    }
  }
  render=function(){
    old();
    if(screenRound!==data.round){
      closeEmbedded();screenRound=data.round;distanceView=false;selectedPlayHole=null;
    }
    tabs.hidden=!screenRound?.c;
    screenState();
  };
  const showBefore=show;
  show=function(id){
    if(id!=='round'&&distanceView)setRoundView(false);
    showBefore(id);
    if(id==='courses'&&management.open)manager();
  };
  new MutationObserver(()=>{
    if(surveyPage?.open)surveyPage.close();
    if(distanceView)setRoundView(false);
    else if(dialog?.open)dialog.close();
    if(management.open)manager();
    tabLabels();
  }).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  window.addEventListener('pagehide',()=>{if(surveyPage?.open)surveyPage.close();if(distanceView)setRoundView(false);else if(dialog?.open)dialog.close();stop();});
  store.ready.then(()=>{manager();});
  if(data.round&&!document.getElementById('round').hidden)render();
})();
