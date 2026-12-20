/* Offline EXIF recognition. Location is used in memory only to suggest courses. */
(function(root,make){const api=make();if(typeof module==='object'&&module.exports)module.exports=api;else root.GolfPhotoVisit=api;})(globalThis,function(){
'use strict';
const limit=15*1024*1024;
const ascii=(v,p,n)=>Array.from({length:n},(_,i)=>String.fromCharCode(v.getUint8(p+i))).join('');
const dateOnly=s=>{
 const m=/^(\d{4}):(\d{2}):(\d{2})(?: \d{2}:\d{2}:\d{2})?\x00*$/.exec(s||'');if(!m)return '';
 const iso=m.slice(1).join('-'),dt=new Date(iso+'T00:00:00Z');
 return m[1]!=='0000'&&Number.isFinite(+dt)&&dt.toISOString().slice(0,10)===iso?iso:'';
};
function tiff(buffer,start,end){
 const v=new DataView(buffer,start,end-start);
 const sig=v.getUint16(0),little=sig===0x4949;
 if(!little&&sig!==0x4d4d)return null;
 const u16=i=>v.getUint16(i,little),u32=i=>v.getUint32(i,little);
 if(u16(2)!==42)return null;
 function ifd(offset){
  if(!Number.isInteger(offset)||offset<8||offset+2>v.byteLength)return new Map();
  const n=u16(offset);
  if(n>512||offset+2+n*12+4>v.byteLength)return new Map();
  const map=new Map();
  for(let i=0;i<n;i++){
   const p=offset+2+i*12,tag=u16(p),type=u16(p+2),count=u32(p+4),size=({2:1,4:4,5:8})[type];
   if(!size||!count||count>100||map.has(tag))continue;
   const k=count*size,loc=k<=4?p+8:u32(p+8);
   if(loc<0||loc+k>v.byteLength)continue;
   const value=type===2?ascii(v,loc,count):type===4&&count===1?u32(loc):type===5&&count===3?
     [0,8,16].map(j=>{const den=u32(loc+j+4);return den?u32(loc+j)/den:NaN;}):null;
   if(value!==null)map.set(tag,value);
  }
  return map;
 }
 const base=ifd(u32(4)),details=ifd(base.get(0x8769)),gps=ifd(base.get(0x8825));
 // DateTimeOriginal or DateTimeDigitized only, not modification date or file timestamp.
 const date=dateOnly(details.get(0x9003))||dateOnly(details.get(0x9004));
 const convert=(arr,ref,dim)=>{
  if(!Array.isArray(arr)||!arr.every(Number.isFinite)||arr[0]<0||arr[0]>dim||arr[1]<0||arr[1]>=60||arr[2]<0||arr[2]>=60)return NaN;
  const letter=String(ref||'').replace(/\x00+$/,'');
  if(!(dim===90?/^[NS]$/:/^[EW]$/).test(letter))return NaN;
  const d=arr[0]+arr[1]/60+arr[2]/3600;
  return d>dim?NaN:('SW'.includes(letter)?-d:d);
 };
 const point=[convert(gps.get(2),gps.get(1),90),convert(gps.get(4),gps.get(3),180)];
 return {date,point:point.every(Number.isFinite)&&(point[0]!==0||point[1]!==0)?point:null};
}
function exif(input){
 let ab;try{ab=input instanceof ArrayBuffer?input:input.buffer.slice(input.byteOffset,input.byteOffset+input.byteLength);}catch{return {date:'',point:null};}
 if(ab.byteLength<8||ab.byteLength>limit)return {date:'',point:null};
 const v=new DataView(ab),n=v.byteLength;
 const read=(p,end)=>{
  try{if(end-p>=6&&ascii(v,p,6)==='Exif\0\0')p+=6;return tiff(ab,p,end);}catch{return null;}
 };
 const empty={date:'',point:null};
 if(v.getUint16(0)===0xffd8){
  for(let p=2;p+4<=n;){
   if(v.getUint8(p++)!==255)break;
   while(p<n&&v.getUint8(p)===255)p++;
   if(p>=n)break;
   const m=v.getUint8(p++);
   if(m===0xda||m===0xd9||m===0||p+2>n)break;
   if(m===0x01||m>=0xd0&&m<=0xd7)continue;
   const len=v.getUint16(p),end=p+len;
   if(len<2||end>n)break;
   if(m===0xe1&&len>=8&&ascii(v,p+2,6)==='Exif\0\0'){const parsed=read(p+2,end);if(parsed&&(parsed.date||parsed.point))return parsed;}
   p=end;
  }
 }else if(v.getUint32(0)===0x89504e47&&v.getUint32(4)===0x0d0a1a0a){
  for(let p=8;p+12<=n;){
   const len=v.getUint32(p),end=p+8+len;
   if(end+4>n)break;
   if(ascii(v,p+4,4)==='eXIf'){const parsed=read(p+8,end);if(parsed&&(parsed.date||parsed.point))return parsed;}
   p=end+4;
  }
 }else if(n>=12&&ascii(v,0,4)==='RIFF'&&ascii(v,8,4)==='WEBP'){
  for(let p=12;p+8<=Math.min(n,v.getUint32(4,true)+8);){
   const len=v.getUint32(p+4,true),end=p+8+len;
   if(end>Math.min(n,v.getUint32(4,true)+8))break;
   if(ascii(v,p,4)==='EXIF'){const parsed=read(p+8,end);if(parsed&&(parsed.date||parsed.point))return parsed;}
   p=end+(len%2);
  }
 }
 return empty;
}
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const validPoint=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=90&&Math.abs(p[1])<=180&&(p[0]!==0||p[1]!==0);
function distance(a,b){
 const rad=Math.PI/180, [x,y]=a.map(v=>v*rad),[z,w]=b.map(v=>v*rad);
 const v=Math.sin((z-x)/2)**2+Math.cos(x)*Math.cos(z)*Math.sin((w-y)/2)**2;
 return 12742*Math.asin(Math.sqrt(Math.max(0,Math.min(1,v))));
}
function candidates(point,rows,{radius=8,max=6,country=norm}={}){
 if(!validPoint(point)||!Array.isArray(rows))return [];
 const keys=new Map();
 for(const c of rows){
  if(!validPoint(c?.coords)||typeof c.name!=='string'||!c.name.trim())continue;
  const d=distance(point,c.coords);if(d>radius)continue;
  const base=JSON.stringify([norm(c.name),country(c.country),norm(c.city)]),near=keys.get(base)||[];
  const at=near.findIndex(x=>distance(x.coords,c.coords)<0.4);
  const row={...c,distanceKm:d};
  if(at<0)near.push(row);
  else if(c.personal&&!near[at].personal||c.personal===near[at].personal&&d<near[at].distanceKm)near[at]=row;
  keys.set(base,near);
 }
 return [...keys.values()].flat().sort((a,b)=>a.distanceKm-b.distanceKm||Number(!!b.personal)-Number(!!a.personal)||a.name.localeCompare(b.name)).slice(0,max);
}
function matchingHistory(rows,visit,{key=norm,countryKey=norm}={}){
 if(!visit.name||!visit.country)return [];
 return rows.filter(r=>countryKey(r.country)===countryKey(visit.country)&&key(r.name)===key(visit.name));
}
function duplicate(rows,visit,opts){
 return visit.date?matchingHistory(rows,visit,opts).find(r=>r.date===visit.date)||null:null;
}
function mount(host,{t,el,btn,getRows,countryKey,onDate,onPick,history,onActivate}){
 const photo=el('input',null,{type:'file',id:'gtVisitPhoto',multiple:'',accept:'image/jpeg,image/png,image/webp,image/heic,image/heif'});
 const label=el('label',t('Golfplatz aus Fotos vorschlagen','Suggest a course from photos'),{for:'gtVisitPhoto'});label.append(photo);
 const explanation=el('small',t('Bis zu 8 Fotos auswählen. Aufnahmezeit und Standort werden nur auf diesem Gerät gelesen. Fotos und GPS-Daten werden nicht gespeichert.','Choose up to 8 photos. Capture dates and locations are read on this device only. Photos and GPS coordinates are not saved.'));
 const status=el('p',null,{role:'status'}),results=el('div',null,{class:'gt-tools','aria-label':t('Golfplatzvorschläge aus Fotostandort','Course suggestions from the photo location')});
 const queue=el('div',null,{class:'gt-tools','aria-label':t('Ausgewählte Fotos','Selected photos')});
 const state={active:false,pending:false,next:null};let epoch=0,files=[],current=null;
 function draw(){
  queue.replaceChildren();
  for(const [ix,f] of files.entries()){
   const b=btn((ix+1)+'. '+f.name,()=>void inspect(f),{class:'secondary','aria-pressed':String(f===current)});
   queue.append(b);
  }
 }
 async function inspect(f){
  const gen=++epoch;current=f;state.active=!!f;state.pending=!!f;results.replaceChildren();status.textContent='';draw();onActivate?.();
  if(!f)return;
  if(!f.size||f.size>limit){state.pending=false;status.textContent=t('Maximal 15 MB pro Foto. Der Besuch lässt sich auch manuell anlegen.','Maximum photo size is 15 MB. You can still add the visit manually.');return;}
  status.textContent=t('Foto wird lokal gelesen …','Reading the photo locally …');
  try{
   const meta=exif(await f.arrayBuffer());
   if(gen!==epoch||!host.isConnected)return;
   if(meta.date)onDate(meta.date);
   if(!meta.point){
    status.textContent=t(meta.date?'Datum aus dem Foto übernommen. Keine Standortdaten gefunden. Bitte wähle den Platz manuell.':'Keine Aufnahmezeit oder Standortdaten gefunden. Bitte ergänze Platz und Datum manuell.',
     meta.date?'Date taken copied. No location metadata found. Choose the course manually.':'No capture date or location found. Enter the course and date manually.');
    return;
   }
   let bundle;
   try{bundle=await getRows();}catch{bundle={rows:[],catalogLoaded:false};}
   if(gen!==epoch||!host.isConnected)return;
   const list=candidates(meta.point,bundle.rows,{country:countryKey});
   if(!list.length){
    status.textContent=!bundle.catalogLoaded?t('Kein passender Platz in den vorhandenen Offline-Daten. Lade bei Bedarf den OpenGC-Katalog oder wähle den Platz manuell.','No match in the available offline data. Load the OpenGC catalog or select the course manually.'):
     t('Innerhalb von 8 km kein Eintrag gefunden. Bitte wähle den Platz manuell.','No course found within 8 km. Choose the course manually.');
    return;
   }
   status.textContent=t('Mögliche Plätze im Umkreis. Bitte prüfe den Treffer.','Possible courses nearby. Please verify the match.');
   for(const c of list){
    const old=history?.(c,meta.date);
    const caption=[c.name,c.city,c.country,c.distanceKm.toLocaleString(t('de','en'),{maximumFractionDigits:1})+' km',c.personal?t('Eigener Bestand','Saved courses'):'OpenGC',old?.label].filter(Boolean).join(' · ');
    results.append(btn(caption,e=>{
     onPick(c);for(const b of results.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===e.currentTarget));
    },{class:'secondary','aria-pressed':'false'}));
   }
   if(list.some(c=>!c.personal))results.append(el('a','OpenGC · ODbL 1.0',{href:'https://opendatacommons.org/licenses/odbl/1-0/',target:'_blank',rel:'noopener'}));
  }catch{if(gen===epoch)status.textContent=t('Metadaten konnten nicht gelesen werden. Bitte ergänze Platz und Datum manuell.','The metadata could not be read. Enter the course and date manually.');}
  finally{if(gen===epoch)state.pending=false;}
 }
 state.next=()=>{
  if(!state.active||files.length<2)return false;
  files=files.filter(f=>f!==current);
  void inspect(files[0]);return true;
 };
 photo.onchange=()=>{
  const selected=[...(photo.files||[])];
  files=selected.slice(0,8);
  if(selected.length>8)explanation.textContent=t('Nur die ersten 8 Fotos werden ausgewertet.','Only the first 8 photos will be analysed.');
  void inspect(files[0]);
 };
 host.append(label,explanation,queue,status,results);
 return state;
}
return {exif,dateOnly,distance,candidates,matchingHistory,duplicate,mount};
});
