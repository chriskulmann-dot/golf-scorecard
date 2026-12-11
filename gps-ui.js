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
  let selected='';
  function courseChoices(){
    const choices=new Map();
    for(const c of [G.leipzigCourse,...catalog,...knownCourses()])choices.set(clubKey(c),c);
    for(const [key,r] of Object.entries(records())){
      if(importedKey(key)&&(r.map||personalHoles(r).length))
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
    const keys=[...new Set([...Object.keys(r.map?.holes||{}),...personalHoles(r)])];
    return keys.filter(n=>{
      const h=G.courseHole(r,n);
      return Object.keys(r.survey?.[n]||{}).length||G.fields.some(k=>G.point(h[k]))||G.route(h.line)||['greens','tees','fairways','bunkers','waters'].some(k=>h[k]?.length);
    }).sort((a,b)=>a-b);
  }
  function manager(){
    const choices=courseChoices();
    management.replaceChildren(E('summary',T('📍 GPS-Karten offline','📍 Offline GPS maps')));
    const picker=E('select');picker.id='gpsCourse';picker.setAttribute('aria-label',T('GPS-Golfplatz wählen','Select GPS course'));
    for(const [k,c] of [...choices].sort((a,b)=>a[1].name.localeCompare(b[1].name))){
      const r=record(c),mark=r.map||personalHoles(r).length?' ✓':'';
      const name=courseName(k,c);
      const o=E('option',name+mark);o.value=k;picker.append(o);
    }
    if(choices.has(selected))picker.value=selected;
    else if(choices.has('golfpark-leipzig'))picker.value='golfpark-leipzig';
    selected=picker.value;
    const c=choices.get(selected);
    picker.onchange=()=>{selected=picker.value;manager();};
    const launch=button(T('GPS-Simulation öffnen','Open GPS simulation'),()=>open(c,1,courseLength(c),false,true));
    launch.id='gpsOpenSimulation';
    management.append(picker,launch);
    if(!c)return;
    const r=record(c),k=clubKey(c),path=packagePath(k),length=courseLength(c);
    const ready=personalHoles(r).length, mapped=Object.keys(r.map?.holes||{}).length;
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
    management.append(button(T('GPS-Punkte ansehen oder bearbeiten','View or edit GPS points'),()=>open(c,Number(mappedHoles(r)[0]||1),length,true)));
    management.append(button(T('GPS-Vermessung öffnen','Open GPS survey'),()=>open(c,1,length,false,false,null,true)));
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
    catalog.find(e=>e.key===clubKey(c))?.pars?.length||18;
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
  .gps-survey{margin:9px 0;padding:9px;border:1px solid #d7e6e8;border-radius:10px;background:white}
  .gps-survey summary,.gps-survey label{font-weight:700}
  .gps-survey label{display:block;margin:6px 0 2px}
  .gps-survey p{margin:8px 0}
  .gps-survey button{max-width:100%;overflow-wrap:anywhere}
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
  // No coordinates in storage or backups. Only the next shot's start lives in this page's memory.
  let shotStart=null,shotLast=null;
  const css={greens:'#38a475',tees:'#556b2f',fairways:'#bddbc6',bunkers:'#e6b56c',waters:'#398bb7',areas:'#b1d3bd',
    front:'#157552',middle:'#064b3d',back:'#239974',tee:'#566e21',bunker:'#a05c18',water:'#156495'};
  function svgNode(tag,attrs){const e=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e;}
  function plot(host,h,map,pos,onPick){
    host.replaceChildren();
    const hasHole=h.surveyHazards?.length||G.fields.some(k=>G.point(h[k]))||h.line||['greens','tees','fairways','bunkers','waters'].some(k=>h[k]?.length);
    if(!hasHole&&!map?.areas?.length)return;
    const layers=hasHole?['fairways','greens','tees','bunkers','waters'].flatMap(k=>(h[k]||[]).map(p=>[k,p])):
      map.areas.map(a=>['areas',a]);
    const points=[
      ...G.fields.filter(k=>G.point(h[k])).map(k=>[k,h[k],coordLabel(k)]),
      ...(h.surveyHazards||[]).map(x=>[x.key.split(':')[0],x.point,surveyLabel(x.key)])
    ];
    const path=h.line||[], coords=[...layers.flatMap(x=>x[1]),...points.map(x=>x[1]),...path];
    if(!coords.length)return;
    const p0=coords[0],lng=Math.cos(p0[0]*Math.PI/180), lonDelta=p=>((p[1]-p0[1]+540)%360-180)*lng;
    const x=coords.map(lonDelta),y=coords.map(p=>p[0]-p0[0]);
    const midX=(Math.min(...x)+Math.max(...x))/2,midY=(Math.min(...y)+Math.max(...y))/2;
    const scale=200/Math.max(Math.max(...x)-Math.min(...x),Math.max(...y)-Math.min(...y),0.00024);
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
    const marker=svgNode('circle',{r:onPick?6.5:5,fill:onPick?'#99205c':'#125adb',stroke:'#fff','stroke-width':onPick?2.5:1.5,'pointer-events':'none'});
    marker.dataset.gpsPlayer=onPick?'simulated':'live';
    const markerTitle=svgNode('title',{});markerTitle.textContent=onPick?T('Virtuelle Position','Virtual position'):T('Deine Position','Your location');
    marker.append(markerTitle);svg.append(marker);
    const move=p=>{
      const [cx,cy]=p?toXY(p):[-1,-1];
      const visible=cx>=0&&cy>=0&&cx<=240&&cy<=240;
      marker.setAttribute('visibility',visible?'visible':'hidden');
      if(visible){marker.setAttribute('cx',cx);marker.setAttribute('cy',cy);}
    };
    move(pos);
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
      (onPick?T('Magenta: virtuelle Position','Magenta: virtual position'):T('Blauer Punkt: du','Blue dot: you')):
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
  function open(c,hole,count,edit=false,startSim=false,inline=null,surveyOpen=false){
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
    const fromRecord=r=>G.courseHole(r,holes.value,greenFor(),teeFor());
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
    const details=E('details');details.open=edit;
    details.append(E('summary',T('Bisherige GPS-Punkte bearbeiten','Edit legacy GPS points')));
    const manual=E('div');
    details.append(line(T('Speichere deine Position direkt am Ziel oder gib Koordinaten als Breite, Länge ein. Eigene Punkte bleiben lokal und sind in deiner JSON-Datensicherung enthalten.','Save your position while standing on the target or enter latitude, longitude. Your points stay on this device and are included in your JSON backup.')),manual);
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
    let shotMessage='',shotRequest=0,locatingShot=false,shotTimer;
    const measure=button('',measureShot);measure.id='gpsShotMeasure';
    const cancelShot=button('',()=>{
      const measuring=shotStart||locatingShot;
      invalidateShot();
      if(measuring)shotStart=null;else shotLast=null;
      paintShot();
    });
    cancelShot.id='gpsShotCancel';
    shotControls.append(measure,cancelShot);
    shots.append(shotHeading,shotControls,shotStatus,shotResult);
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
            finish('');
            return;
          }
          const result=G.shotDistance(shotStart,current.fix);
          if(!result){finish(noFix());return;}
          shotLast=result;shotStart=null;
          finish('');
        },error=>finish(error.code===1?
          T('Standort nicht freigegeben. Erlaube den Standort für die App und versuche es erneut.','Location denied. Allow location for the app and try again.'):noFix()),
        {enableHighAccuracy:true,maximumAge:0,timeout:12000});
      }catch{finish(noFix());}
    }
    const close=button(T('Schließen','Close'),()=>{stop();modal.close();});
    const pointType=E('select');pointType.id='gpsPointType';pointType.setAttribute('aria-label',T('Zielpunkt','Target'));
    for(const k of G.fields){const o=E('option',coordLabel(k));o.value=k;pointType.append(o);}
    const input=E('input');input.type='text';input.id='gpsCoordinates';input.placeholder='18.44000, -68.86500';
    input.setAttribute('aria-label',T('Koordinaten (Breite, Länge)','Coordinates (latitude, longitude)'));
    const manualStatus=line('');manualStatus.setAttribute('aria-live','polite');
    const save=async(p)=>{
      if(sim||!modal.open)return;
      if(!G.point(p)){manualStatus.textContent=T('Bitte gültige Koordinaten eingeben. Beispiel: 18.44000, -68.86500','Enter valid coordinates. Example: 18.44000, -68.86500');return;}
      const h=holes.value,k=pointType.value;
      if(!await write(liveCourse,old=>({...old,manual:{...old.manual,[h]:{...old.manual?.[h],[k]:p}}})))return;
      manualStatus.textContent=T('Eigener Punkt gespeichert.','Personal point saved.');refreshPoint();repaint();if(management.open)manager();
    };
    const use=button(T('Aktuellen Standort als Punkt speichern','Save current location as target'),()=>{
      if(!sim&&last&&last.accuracy<=20&&Date.now()-last.time<=30000)save(last.point);
    });use.id='gpsUseLocation';
    const remove=button(T('Eigenen Punkt entfernen','Remove personal point'),async()=>{
      if(sim||!modal.open)return;
      const h=holes.value,k=pointType.value;
      if(!record(liveCourse).manual?.[h]?.[k]||!confirm(T('Diesen eigenen Punkt entfernen?','Remove this personal point?')))return;
      await write(liveCourse,old=>{const m={...old.manual},row={...m[h]};delete row[k];if(Object.keys(row).length)m[h]=row;else delete m[h];return {...old,manual:m};});
      refreshPoint();repaint();if(management.open)manager();
    });
    const saveManual=button(T('Koordinaten speichern','Save coordinates'),()=>save(G.coordinate(input.value)));
    manual.append(pointType,input,saveManual,use,remove,manualStatus);
    function refreshPoint(){
      const h=record(liveCourse).manual?.[holes.value],k=pointType.value;
      input.value=h?.[k]?.join(', ')||'';remove.disabled=!h?.[k];
    }
    const survey=E('details');survey.className='gps-survey';survey.id='gpsSurvey';survey.open=surveyOpen;
    const surveyTarget=E('select');surveyTarget.id='gpsSurveyTarget';
    const targetLabel=E('label',T('Messpunkt','Survey point'));targetLabel.htmlFor=surveyTarget.id;
    const surveyCoord=E('input');surveyCoord.type='text';surveyCoord.id='gpsSurveyCoordinate';
    surveyCoord.placeholder=T('Breite, Länge','Latitude, longitude');surveyCoord.autocomplete='off';
    const coordField=E('label',T('Koordinaten bearbeiten (Breite, Länge)','Edit coordinates (latitude, longitude)'));coordField.htmlFor=surveyCoord.id;
    const surveyNote=line('');surveyNote.id='gpsSurveyStatus';surveyNote.setAttribute('role','status');
    let surveySession=0,surveyTimer,measuringSurvey=false,surveyHole='';
    const captureButton=button(T('GPS-Punkt speichern','Save GPS point'),()=>captureSurvey());captureButton.id='gpsSurveyCapture';
    const correctButton=button(T('Koordinaten speichern','Save coordinates'),()=>changeSurvey('manual'));correctButton.id='gpsSurveyCorrect';
    const deleteButton=button(T('Messpunkt löschen','Delete survey point'),()=>changeSurvey('delete'));deleteButton.id='gpsSurveyDelete';
    const editSurvey=E('details');
    editSurvey.append(E('summary',T('Koordinaten bearbeiten oder löschen','Edit or delete coordinates')),coordField,surveyCoord,correctButton,deleteButton);
    survey.append(E('summary',T('GPS-Vermessung','GPS survey')),
      line(T('Stell dich am Messpunkt hin und speichere deine GPS-Position. Hindernisse erfasst du als einzelne Punkte, nicht als Umrisse.','Stand at the target and save your GPS position. Hazards are recorded as point targets, not outlines.')),
      targetLabel,surveyTarget,captureButton,surveyNote,editSurvey);
    function invalidateSurvey(){
      surveySession++;clearTimeout(surveyTimer);measuringSurvey=false;
    }
    const currentObs=()=>record(liveCourse).survey?.[holes.value]?.[surveyTarget.value];
    function refreshSurvey(force=false){
      if(sim)return;
      const key=clubKey(liveCourse)+':'+holes.value;
      const changed=surveyHole!==key;
      if(changed||force){
        if(changed){
          invalidateSurvey();
          const dual=G.dualGuava(liveCourse,holes.value);
          const valid=G.surveySlots.filter(k=>!dual||!k.startsWith('green:')||/^green:(?:left|right):/.test(k));
          optionsFor(surveyTarget,[[ '',T('Messpunkt auswählen','Select a survey point')],
            ...valid.map(slot=>[slot,surveyLabel(slot)])],dual?'':'green:main:middle');
          surveyHole=key;
          if(dual&&/^(?:left|right)$/.test(greenFor()))surveyTarget.value='green:'+greenFor()+':middle';
        }
        const o=currentObs();
        surveyCoord.value=o?.point?.join(', ')||'';
        surveyNote.textContent=o?sourceLabel(o.source)+(o.source==='gps'?' · ±'+G.convert(o.accuracy,unit())+' '+unit():''):
          T('Noch kein eigener Messpunkt gespeichert.','No personal survey point saved yet.');
      }
      const enabled=!measuringSurvey&&!!surveyTarget.value&&!!holes.value;
      captureButton.disabled=correctButton.disabled=!enabled;
      deleteButton.disabled=!enabled||!currentObs();
    }
    surveyTarget.onchange=()=>{invalidateSurvey();refreshSurvey(true);};
    survey.addEventListener('toggle',()=>{if(!survey.open)invalidateSurvey();refreshSurvey();});
    function surveyAnchor(){
      return {course:liveCourse,key:clubKey(liveCourse),hole:holes.value,slot:surveyTarget.value};
    }
    function sameSurvey(a){
      return modal.open&&!sim&&survey.open&&clubKey(liveCourse)===a.key&&holes.value===a.hole&&surveyTarget.value===a.slot;
    }
    async function commitSurvey(a,obs){
      if(!sameSurvey(a))return;
      if(!await write(a.course,old=>G.surveyUpdate(old,a.hole,a.slot,obs))||!sameSurvey(a))return;
      if(obs&&a.slot.startsWith('green:'))greenByHole.set(variantKey(),a.slot.split(':')[1]);
      if(management.open)manager();
      refreshSurvey(true);repaint();
    }
    function changeSurvey(kind){
      if(sim||measuringSurvey||!surveyTarget.value)return;
      const anchor=surveyAnchor();
      if(kind==='delete'){
        if(currentObs()&&confirm(T('Diesen selbst erfassten Messpunkt löschen?','Delete this personal survey point?')))commitSurvey(anchor,null);
        return;
      }
      const point=G.coordinate(surveyCoord.value);
      if(!point){surveyNote.textContent=T('Bitte gültige Koordinaten eingeben.','Enter valid latitude and longitude.');return;}
      commitSurvey(anchor,{point,source:'manual',accuracy:null,at:new Date().toISOString()});
    }
    function captureSurvey(){
      if(sim||measuringSurvey||!surveyTarget.value||!survey.open)return;
      if(!navigator.geolocation?.getCurrentPosition){
        surveyNote.textContent=T('Standort ist nicht verfügbar.','Location is unavailable.');return;
      }
      if(currentObs()&&!confirm(T('Diesen Messpunkt neu vermessen und ersetzen?','Measure again and replace this point?')))return;
      const anchor=surveyAnchor(),token=++surveySession,requested=Date.now();
      measuringSurvey=true;
      surveyNote.textContent=T('GPS-Punkt wird erfasst. Bleib kurz stehen.','Getting a GPS point. Hold still.');
      refreshSurvey();
      const active=()=>token===surveySession&&measuringSurvey&&sameSurvey(anchor);
      const failure=s=>{
        if(!active())return;
        invalidateSurvey();refreshSurvey();surveyNote.textContent=s;
      };
      const noFix=()=>T('Kein frischer GPS-Punkt empfangen.','No fresh GPS point received.');
      surveyTimer=setTimeout(()=>failure(noFix()),16000);
      try{
        navigator.geolocation.getCurrentPosition(position=>{
          if(!active())return;
          const measured=G.shotFix(position,requested);
          if(!measured.fix){
            failure(measured.error==='coarse'?T('GPS zu ungenau. Warte auf ±20 m oder besser.','GPS not accurate enough. Wait for ±20 m or better.'):noFix());
            return;
          }
          invalidateSurvey();refreshSurvey();
          const f=measured.fix;
          commitSurvey(anchor,{point:f.point,source:'gps',accuracy:f.accuracy,at:new Date(f.time).toISOString()});
        },error=>failure(error.code===1?T('Standort nicht freigegeben. Erlaube ihn im Browser.','Location denied. Allow it in your browser.'):noFix()),
        {enableHighAccuracy:true,maximumAge:0,timeout:12000});
      }catch{failure(noFix());}
    }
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
      invalidateShot();invalidateSurvey();
      stop();
      if(next)liveHole=holes.value;
      else if(simChoices.has(simPicker.value))chooseLive(simPicker.value,holes.value);
      sim=next;
      if(inline)mapDetails.open=next;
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
        refreshPoint();
        repaint();
      }
    }
    livePicker.onchange=()=>{
      if(sim)return;
      stop();
      const key=livePicker.value,chosen=liveChoices.get(key);
      if(!chosen)return;
      chooseLive(key,key===initialKey?hole:(mappedHoles(record(chosen))[0]||1));
      fillLive(liveHole);refreshPoint();repaint();
    };
    simPicker.onchange=()=>{if(sim)loadSimCourse('1');};
    function setVirtual(p,sync=true){
      if(!sim||!G.point(p))return;
      virtual=p.slice();
      if(sync)slider.value=String(Math.round(G.progress(track,virtual)*100));
      repaint(true);
    }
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
      hazardList.replaceChildren(list.childElementCount?list:line(T('Keine Hindernisse für diese Bahn kartiert.','No hazards mapped for this hole.')));
    }
    function repaint(moveOnly=false){
      const u=unit(),r=sim?simRecord||{}:record(liveCourse),h=fromRecord(r);
      const current=!sim&&last&&Date.now()-last.time<=30000?last:null;
      const pos=sim?virtual:current?.point;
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
        hazards.hidden=!sim&&!h.surveyHazards?.length&&!h.bunkers?.length&&!h.waters?.length;
        survey.hidden=sim;refreshVariants(r);refreshSurvey();
        if(inline){
          mapDetails.hidden=!r.map&&!h.surveyHazards?.length&&!G.fields.some(k=>G.point(h[k]));
        }
        course.hidden=geo.hidden=details.hidden=sim;
        livePicker.hidden=sim||livePicker.options.length<2;
        geo.disabled=saveManual.disabled=sim;
        if(sim)remove.disabled=true;
        simPicker.disabled=!simChoices.size;
        slider.disabled=!track;
        tee.disabled=!G.teePosition(h);
        geo.textContent=watch!==null?T('Standort stoppen','Stop location'):T('Standort starten','Start location');
        use.disabled=sim||!current||current.accuracy>20;
        simHint.textContent=sim&&!simRecord?
          (simChoices.size?T('Wähle oben eine heruntergeladene Karte.','Choose a downloaded map above.'):
            T('Lade zuerst eine Karte in der Golfplatzverwaltung herunter. Eine reine Platzumrandung reicht nicht.','Download a map in Course management first. A course boundary alone is not enough.')):
          [G.teePosition(h)?'':T('Kein Abschlagpunkt.','No tee point.'),track?'':T('Keine kartierte Spiellinie.','No mapped line of play.')].filter(Boolean).join(' ');
        attributionHost.replaceChildren(...(r.map?[attribution(r.map)]:[]));
      }
      note.textContent=sim?(virtual?T('Virtuelle Position. Keine Standortfreigabe nötig.','Virtual position. No location permission required.'):
        simRecord?T('Tippe auf die Bahnskizze oder nutze den Regler, falls vorhanden.','Tap the hole diagram or use the slider if available.'):''):
        error||(current?T('GPS-Genauigkeit: ±','GPS accuracy: ±')+G.convert(current.accuracy,u)+' '+u+
        (current.accuracy>20?' · '+T('Ungenau. GPS-Punktaufnahme deaktiviert.','Low accuracy. GPS point capture disabled.'):''):
        watch!==null?T('Warte auf Standort …','Waiting for location …'):T('Standort ist aus.','Location is off.'));
      if(greenFor()==='main'&&r.map&&['front','middle','back'].some(k=>G.point(r.map.holes?.[holes.value]?.[k])&&!r.manual?.[holes.value]?.[k]&&!h.surveySources?.[k]))
        note.textContent+=' '+T('OSM-Grünziele entlang der Spielrichtung berechnet, keine Fahnenposition.','OSM green targets calculated along the line of play, not a pin position.');
      if(G.dualGuava(variantCourse(),holes.value)&&!greenFor())
        note.textContent+=' '+T('Bahn 13 hat zwei Grüns. Wähle das heute gespielte Grün.','Hole 13 has two greens. Select the green in play.');
      const origins=[...new Set([...Object.values(h.surveySources||{}),...(h.surveyHazards||[]).map(o=>o.source)])];
      if(origins.length)note.textContent+=' '+origins.map(sourceLabel).join(' · ')+'.';
      if(!sim&&clubKey(liveCourse)!==initialKey)
        note.textContent+=' '+T('Die ausgewählte GPS-Karte ändert die Scorecard nicht.','The selected GPS map does not change the scorecard.');
      if((!sim||simRecord)&&!['front','middle','back'].every(k=>G.point(h[k])))note.textContent+=' '+T('Fehlende Grünpunkte werden nicht geschätzt.','Missing green targets are not estimated.');
      if(moveOnly)moveMarker?.(pos);
      else moveMarker=plot(diagram,h,r.map,pos,sim?setVirtual:null);
      if(!hazards.hidden)paintHazards(h,u,pos);
      paintShot();
    }
    holes.onchange=()=>{
      const selectedMap=sim?simPicker.value:clubKey(liveCourse);
      if(selectedMap===initialKey)inline?.onHole(Number(holes.value));
      if(sim)resetSimHole();else{manualStatus.textContent='';refreshPoint();repaint();}
    };
    pointType.onchange=()=>{manualStatus.textContent='';refreshPoint();};
    modal.addEventListener('close',()=>{
      invalidateShot();invalidateSurvey();
      virtual=null;track=null;simRecord=null;simChoices.clear();moveMarker=null;
      if(dialog===modal){stop();dialog=null;}modal.remove();
    });
    if(inline){
      modal.append(title,course,modes,banner,livePicker,simPicker,controls,variantBar,values,note,geo,shots,mapDetails,simControls,hazards,survey,details);
      inline.host.append(modal);modal.show();
    }else{
      // Moving existing children out of the optional details keeps the course-management dialog unchanged.
      modal.append(title,modes,banner,course,livePicker,simPicker,controls,variantBar,values,note,geo,shots,diagram,simControls,hazards,attributionHost,survey,details,close);
      document.body.append(modal);modal.showModal();
    }
    refreshPoint();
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
                    if(choice)open(choice,Number(Object.keys(map.holes)[0]),courseLength(choice),false,true);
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
      embedded=open(r.c,initial,nums.length,false,false,{host:distanceBody,numbers:nums,onHole:h=>{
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
    if(distanceView)setRoundView(false);
    else if(dialog?.open)dialog.close();
    if(management.open)manager();
    tabLabels();
  }).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  window.addEventListener('pagehide',()=>{if(distanceView)setRoundView(false);else if(dialog?.open)dialog.close();stop();});
  store.ready.then(()=>{manager();});
  if(data.round&&!document.getElementById('round').hidden)render();
})();
