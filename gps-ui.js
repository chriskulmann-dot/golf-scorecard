(()=>{
  'use strict';
  const G=window.GolfbagGPS, store=window.GolfbagGPSStore, unitKey='golfbag-gps-unit-v1';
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
  const clubKey=c=>catalog.includes(c)?c.key:G.catalogMatch(c,catalog)||G.key(c,canonical(c));
  const unit=()=>get(unitKey,'m')==='yd'?'yd':'m';
  const knownCourses=()=>[...data.courses,...data.archive.map(r=>r.c),data.round?.c].filter(c=>c?.name);
  function readRecord(c,all){
    const key=clubKey(c);
    if(all[key])return all[key];
    if(!key.startsWith('course:')){
      // Preserve manually mapped points from the earlier GPS pilot's per-course keys.
      const manual={};
      for(const oldCourse of [...knownCourses(),c].filter(x=>clubKey(x)===key)){
        const old=all[G.legacyKey(oldCourse,canonical(oldCourse))];
        for(const [h,p] of Object.entries(old?.manual||{}))manual[h]={...manual[h],...p};
      }
      return {manual};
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
  function manager(){
    const choices=new Map();
    for(const c of [G.leipzigCourse,...catalog,...knownCourses()])choices.set(clubKey(c),c);
    management.replaceChildren(E('summary',T('📍 GPS-Karten offline','📍 Offline GPS maps')));
    const picker=E('select');picker.id='gpsCourse';picker.setAttribute('aria-label',T('GPS-Golfplatz wählen','Select GPS course'));
    for(const [k,c] of [...choices].sort((a,b)=>a[1].name.localeCompare(b[1].name))){
      const r=record(c),mark=r.map||Object.keys(r.manual||{}).length?' ✓':'';
      const name=catalog.find(e=>e.key===k)?.name||(k==='golfpark-leipzig'?'GolfPark Leipzig · '+T('Meisterschaftsplatz','Championship'):c.name);
      const o=E('option',name+mark);o.value=k;picker.append(o);
    }
    if(choices.has(selected))picker.value=selected;
    else if(choices.has('golfpark-leipzig'))picker.value='golfpark-leipzig';
    selected=picker.value;
    const c=choices.get(selected);
    picker.onchange=()=>{selected=picker.value;manager();};
    management.append(picker);
    if(!c)return;
    const r=record(c),k=clubKey(c),path=packagePath(k),length=catalog.find(e=>e.key===k)?.pars?.length||18;
    const ready=Object.keys(r.manual||{}).length, mapped=Object.keys(r.map?.holes||{}).length;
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
    }else management.append(line(T('Für diesen Platz gibt es noch kein geprüftes Kartenpaket. Eigene Punkte kannst du trotzdem erfassen.','No verified map package is available for this course. You can still save your own points.')));
    management.append(button(T('GPS-Punkte ansehen oder bearbeiten','View or edit GPS points'),()=>open(c,1,length,true)));
    if(r.map){
      management.append(button(T('Heruntergeladene Karte löschen','Delete downloaded map'),async()=>{
        if(!confirm(T('Nur die Karte löschen? Deine eigenen GPS-Punkte bleiben erhalten.','Delete the map only? Your personal GPS points will be kept.')))return;
        if(await write(c,old=>({manual:old.manual||{}})))manager();
      }),attribution(r.map));
    }
  }
  management.addEventListener('toggle',()=>{if(management.open)manager();});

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
  .gps-dialog summary{cursor:pointer}.gps-dialog button{min-height:42px}
  @media print{.gps-button,.gps-dialog{display:none!important}}`;
  document.head.append(style);
  let dialog,watch=null,last=null,error='',expiry,session=0;
  const css={greens:'#38a475',tees:'#556b2f',bunkers:'#e6b56c',waters:'#398bb7',areas:'#b1d3bd',
    front:'#157552',middle:'#064b3d',back:'#239974',tee:'#566e21',bunker:'#a05c18',water:'#156495'};
  function svgNode(tag,attrs){const e=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e;}
  function plot(host,h,map,pos){
    host.replaceChildren();
    const hasHole=G.fields.some(k=>G.point(h[k]))||h.line||['greens','tees','bunkers','waters'].some(k=>h[k]?.length);
    if(!hasHole&&!map?.areas?.length)return;
    const layers=hasHole?['greens','tees','bunkers','waters'].flatMap(k=>(h[k]||[]).map(p=>[k,p])):
      map.areas.map(a=>['areas',a]);
    const points=G.fields.filter(k=>G.point(h[k])).map(k=>[k,h[k]]);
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
    for(const [k,p] of layers)svg.append(svgNode('polygon',{points:p.map(v=>toXY(v).join(',')).join(' '),fill:css[k],stroke:'#48695d','stroke-width':'.7'}));
    if(path.length)svg.append(svgNode('polyline',{points:path.map(v=>toXY(v).join(',')).join(' '),stroke:'#305b48','stroke-width':'2',fill:'none','stroke-dasharray':'5 3'}));
    for(const [k,p] of points){
      const [cx,cy]=toXY(p),dot=svgNode('circle',{cx,cy,r:k==='middle'?5:3.5,fill:css[k],stroke:'#fff','stroke-width':'1'});
      const title=svgNode('title',{});title.textContent=coordLabel(k);dot.append(title);svg.append(dot);
    }
    if(pos){
      const [cx,cy]=toXY(pos);
      if(cx>5&&cy>5&&cx<235&&cy<235)svg.append(svgNode('circle',{cx,cy,r:5,fill:'#125adb',stroke:'#fff','stroke-width':'1.5'}));
    }
    const n=svgNode('text',{x:226,y:17,'text-anchor':'middle',fill:'#10243a','font-size':11});n.textContent='N';svg.append(n);
    host.append(svg,line(hasHole?T('Grün: Grünfläche · Oliv: Abschlag · Sand: Bunker · Hellblau: Wasser · Blauer Punkt: du','Green: green · Olive: tee · Sand: bunker · Light blue: water · Blue dot: you'):
      T('Nur kartierte Platzfläche, keine Bahnskizze.','Mapped course area only, not a hole diagram.')));
  }
  function stop(){
    session++;
    if(watch!==null){navigator.geolocation?.clearWatch(watch);watch=null;}
    clearTimeout(expiry);last=null;error='';
  }
  function open(c,hole,count,edit=false){
    if(dialog?.open){dialog.close();dialog.remove();stop();}
    dialog=E('dialog');const modal=dialog;dialog.className='gps-dialog';dialog.dataset.gpsOwn='1';
    const title=E('h2',T('GPS-Entfernung','GPS distance'));title.id='gpsTitle';modal.setAttribute('aria-labelledby',title.id);
    const course=E('p',c.name);
    const controls=E('div');controls.className='gps-controls';
    const holes=E('select');holes.setAttribute('aria-label',T('GPS-Bahn','GPS hole'));holes.id='gpsHole';
    for(let i=1;i<=count;i++){const o=E('option',T('Bahn ','Hole ')+i);o.value=i;holes.append(o);}
    holes.value=String(hole);
    const units=button('',()=>{try{set(unitKey,unit()==='m'?'yd':'m');}catch{} repaint();});units.id='gpsUnits';
    controls.append(holes,units);
    const values=E('div');values.className='gps-readings';values.id='gpsReadings';
    const note=line('');note.id='gpsStatus';note.setAttribute('aria-live','polite');
    const diagram=E('div');const attributionHost=E('div');
    const details=E('details');details.open=edit;
    details.append(E('summary',T('GPS-Punkte manuell bearbeiten','Edit GPS points manually')));
    const manual=E('div');
    details.append(line(T('Speichere deine Position direkt am Ziel oder gib Koordinaten als Breite, Länge ein. Eigene Punkte bleiben lokal und sind in deiner JSON-Datensicherung enthalten.','Save your position while standing on the target or enter latitude, longitude. Your points stay on this device and are included in your JSON backup.')),manual);
    const geo=button(T('Standort starten','Start location'),()=>{
      if(watch!==null){stop();repaint();return;}
      if(!navigator.geolocation){error=T('Standort ist in diesem Browser nicht verfügbar.','Location is unavailable in this browser.');repaint();return;}
      const token=++session;
      try{
        watch=navigator.geolocation.watchPosition(p=>{
          if(session!==token||!modal.open)return;
          last=G.capture(p);error=last?'':T('GPS-Position nicht aktuell.','GPS fix is out of date.');
          clearTimeout(expiry);
          if(last)expiry=setTimeout(()=>{last=null;error=T('GPS-Position nicht aktuell.','GPS fix is out of date.');repaint();},Math.max(0,last.time+30000-Date.now()));
          repaint();
        },e=>{
          if(session!==token||!modal.open)return;
          const message=e.code===1?T('Standort nicht freigegeben. Prüfe die Standortberechtigung.','Location denied. Check the site’s location permission.'):
            T('Kein frischer GPS-Empfang. Versuche es im Freien.','No fresh GPS fix. Try outdoors.');
          if(e.code===1)stop();else{clearTimeout(expiry);last=null;}
          error=message;repaint();
        },{enableHighAccuracy:true,maximumAge:0,timeout:16000});
      }catch{stop();error=T('Der Standort konnte nicht gestartet werden.','Location could not start.');}
      repaint();
    });
    const close=button(T('Schließen','Close'),()=>{stop();modal.close();});
    const pointType=E('select');pointType.id='gpsPointType';pointType.setAttribute('aria-label',T('Zielpunkt','Target'));
    for(const k of G.fields){const o=E('option',coordLabel(k));o.value=k;pointType.append(o);}
    const input=E('input');input.type='text';input.id='gpsCoordinates';input.placeholder='18.44000, -68.86500';
    input.setAttribute('aria-label',T('Koordinaten (Breite, Länge)','Coordinates (latitude, longitude)'));
    const manualStatus=line('');manualStatus.setAttribute('aria-live','polite');
    const save=async(p)=>{
      if(!G.point(p)){manualStatus.textContent=T('Bitte gültige Koordinaten eingeben. Beispiel: 18.44000, -68.86500','Enter valid coordinates. Example: 18.44000, -68.86500');return;}
      const h=holes.value,k=pointType.value;
      if(!await write(c,old=>({...old,manual:{...old.manual,[h]:{...old.manual?.[h],[k]:p}}})))return;
      manualStatus.textContent=T('Eigener Punkt gespeichert.','Personal point saved.');refreshPoint();repaint();if(management.open)manager();
    };
    const use=button(T('Aktuellen Standort als Punkt speichern','Save current location as target'),()=>{
      if(last&&last.accuracy<=20&&Date.now()-last.time<=30000)save(last.point);
    });use.id='gpsUseLocation';
    const remove=button(T('Eigenen Punkt entfernen','Remove personal point'),async()=>{
      const h=holes.value,k=pointType.value;
      if(!record(c).manual?.[h]?.[k]||!confirm(T('Diesen eigenen Punkt entfernen?','Remove this personal point?')))return;
      await write(c,old=>{const m={...old.manual},row={...m[h]};delete row[k];if(Object.keys(row).length)m[h]=row;else delete m[h];return {...old,manual:m};});
      refreshPoint();repaint();if(management.open)manager();
    });
    manual.append(pointType,input,button(T('Koordinaten speichern','Save coordinates'),()=>save(G.coordinate(input.value))),use,remove,manualStatus);
    function refreshPoint(){
      const h=record(c).manual?.[holes.value],k=pointType.value;
      input.value=h?.[k]?.join(', ')||'';remove.disabled=!h?.[k];
    }
    function repaint(){
      const u=unit(),r=record(c),h=G.courseHole(r,holes.value);
      const current=last&&Date.now()-last.time<=30000?last:null;
      const d=G.distances(current?.point,h,u);
      units.textContent=T('Einheit: ','Unit: ')+u;units.setAttribute('aria-label',T('Meter oder Yards umschalten','Toggle metres or yards'));
      values.replaceChildren(...Object.entries(d).map(([k,v])=>{
        const p=E('div');p.className='gps-reading';
        p.append(E('small',coordLabel(k)),E('strong',v===null?'–':v+' '+u));return p;
      }));
      geo.textContent=watch!==null?T('Standort stoppen','Stop location'):T('Standort starten','Start location');
      use.disabled=!current||current.accuracy>20;
      note.textContent=error||(current?T('GPS-Genauigkeit: ±','GPS accuracy: ±')+G.convert(current.accuracy,u)+' '+u+
        (current.accuracy>20?' · '+T('Ungenau. GPS-Punktaufnahme deaktiviert.','Low accuracy. GPS point capture disabled.'):''):
        watch!==null?T('Warte auf Standort …','Waiting for location …'):T('Standort ist aus.','Location is off.'));
      if(r.map&&['front','middle','back'].some(k=>G.point(r.map.holes?.[holes.value]?.[k])&&!r.manual?.[holes.value]?.[k]))
        note.textContent+=' '+T('OSM-Grünziele entlang der Spielrichtung berechnet, keine Fahnenposition.','OSM green targets calculated along the line of play, not a pin position.');
      if(!['front','middle','back'].every(k=>G.point(h[k])))note.textContent+=' '+T('Fehlende Grünpunkte werden nicht geschätzt.','Missing green targets are not estimated.');
      plot(diagram,h,r.map,current?.point);
    }
    holes.onchange=()=>{manualStatus.textContent='';refreshPoint();repaint();};
    pointType.onchange=()=>{manualStatus.textContent='';refreshPoint();};
    modal.addEventListener('close',()=>{if(dialog===modal){stop();dialog=null;}modal.remove();});
    modal.append(title,course,controls,values,note,geo,diagram,attributionHost,details,close);
    if(record(c).map)attributionHost.append(attribution(record(c).map));
    document.body.append(modal);modal.showModal();refreshPoint();repaint();
  }
  const old=render;
  render=function(){
    old();
    const r=data.round,host=document.getElementById('roundBody');
    if(!r?.c||!host)return;
    const toggle=button(T('📍 GPS-Entfernung','📍 GPS distance'),()=>{
      const layout=window.GolfbagWHS.parts(r), count=layout.n===9?9:18, offset=layout.offset;
      const current=Number.isInteger(r.flightHole)?r.flightHole:Math.max(0,r.scores.findIndex(s=>s===''||s==null));
      // The scorecard's compact play uses an index in its displayed card.
      const mapHoles=catalog.find(e=>e.key===clubKey(r.c))?.pars?.length||18;
      open(r.c,Math.min(mapHoles,offset+Math.min(count-1,current)+1),mapHoles);
    });
    toggle.id='gpsRoundButton';toggle.classList.add('gps-button');toggle.dataset.gpsOwn='1';
    host.prepend(toggle);
  };
  const showBefore=show;
  show=function(id){showBefore(id);if(id==='courses'&&management.open)manager();};
  new MutationObserver(()=>{if(dialog?.open)dialog.close();if(management.open)manager();const b=document.getElementById('gpsRoundButton');if(b)b.textContent=T('📍 GPS-Entfernung','📍 GPS distance');})
    .observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  window.addEventListener('pagehide',()=>{if(dialog?.open)dialog.close();stop();});
  store.ready.then(()=>{manager();});
  if(data.round&&!document.getElementById('round').hidden)render();
})();
