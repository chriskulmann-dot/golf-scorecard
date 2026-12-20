/* Local privacy/export UI. Actual storage wipe is intentionally an injected
   app operation, never an export-side IndexedDB or Storage.clear(). */
(function(root){
'use strict';
const E=root.GolfDataExport,T=root.GolfTabular;
if(!E||!T)return;
const en=()=>document.documentElement.lang==='en';
const L=(de,gb)=>en()?gb:de;
const label=id=>L(...E.defs[id]);
const A=v=>Array.isArray(v)?v:[];
function element(tag,caption,c){
 const n=document.createElement(tag);
 if(c)n.className=c;
 if(caption!=null)n.textContent=caption;
 return n;
}
function button(c,fn,cls='secondary'){
 const b=element('button',c,cls);b.type='button';b.onclick=fn;
 return b;
}
const providers=()=>[
 ['GitHub Pages / Cloudflare Pages',L('Liefert App-Dateien. Wie bei jedem Webseitenaufruf fällt die IP-Adresse beim Host an.','Hosts the app files. Like any website visit, the host receives your IP address.')],
 ['Cloudflare Worker / GolfCourseAPI',L('Bei „Weltweit online“ werden Suchbegriff oder Platz-ID für die Online-Platzsuche gesendet.','“Worldwide online” sends the query or course ID for online course search.')],
 ['Photon / Overpass (OpenStreetMap)',L('Nur bei der Online-GPS-Platzsuche: Suchbegriff, gewählte öffentliche Platz-ID und Kartenausschnitt. Deine Geräteposition geht dafür nicht an diese Dienste.','Only for online GPS course lookup: search term, selected public course ID and map bounds. Your device location is not sent to these services for this.')],
 ['Wikidata',L('Bei der optionalen Platzsuche im Scorekartenimport: öffentlicher Platzname zur Ergänzung, keine Scorekarte und kein Foto.','For optional course lookup in scorecard import: public course name for metadata, not a scorecard or a photo.')],
 ['jsDelivr',L('Kann beim ersten Einsatz OCR-, PDF- oder Tabellenbibliotheken laden. Deine Importdatei wird dabei nicht hochgeladen.','May fetch OCR, PDF or spreadsheet libraries on first use. Your import file is not uploaded.')],
 ['OpenGC',L('Der verlinkte öffentliche Katalog-Download braucht Internet. Ein bereits importierter Katalog wird lokal durchsucht.','The linked public catalog download requires internet. An imported catalog is searched locally.')]
];
function mount(host,ctx){
 host.setAttribute('translate','no');host.classList.add('golf-privacy');
 const status=element('p',null,'muted');
 status.setAttribute('role','status');
 const fallback=element('a',L('Datei herunterladen','Download file'),'golf-privacy-download');
 fallback.hidden=true;
 let url=null,busy=false,extras;
 function clearLink(){if(url)URL.revokeObjectURL(url);url=null;fallback.hidden=true;fallback.removeAttribute('href');}
 function download(name,data,type){
  clearLink();
  url=URL.createObjectURL(new Blob([data],{type}));fallback.href=url;fallback.download=name;fallback.hidden=false;
  fallback.click();
  status.textContent=L('Datei erstellt. Falls kein Download startet, tippe auf den Link.','File ready. If the download does not start, tap the link.');
 }
 const nowDate=()=>new Date().toISOString().slice(0,10);
 function msg(s){status.textContent=s;}
 const checks=new Map();
 function selected(){return E.keys.filter(k=>checks.get(k)?.checked);}
 function dayAndRows(d){
  const own=E.ownRounds(d),visits=E.ownLife(d).filter(x=>x.kind==='visit'),p=d.golfPersonalV1?.[d.profile?.id];
  return [
   [L('Eigene archivierte Scorekarten','My archived scorecards'),own.length],
   [L('Eigene historische Besuche','My historical visits'),visits.length],
   [L('Hinterlegte Abschläge','Saved tees'),A(d.courses).length],
   [L('Eigene Missionen','My missions'),A(p?.missions).length],
   [L('Eigene Schläger','My clubs'),A(p?.clubs).length],
   [L('Begleiterprofile','Companion profiles'),A(d.friends).filter(f=>!f?.deleted).length]
  ];
 }
 const head=element('p',L(
  'Dein Profil, Scorekarten, Notizen und Fotos bleiben in diesem Browser, solange du sie nicht absichtlich exportierst oder teilst. Live- und Probeversion speichern getrennt. Ein Browserwechsel oder das Löschen der Websitedaten kann deine lokale Kopie entfernen.',
  'Your profile, scorecards, notes and photos stay in this browser unless you deliberately export or share them. Live and preview keep separate storage. Switching browsers or clearing site data can remove your local copy.'));
 const overview=element('details');overview.append(element('summary',L('Was ist lokal gespeichert?','What is stored locally?')));
 const counts=element('dl');
 function drawCounts(){counts.replaceChildren(...dayAndRows(ctx.snapshot()).map(([name,n])=>{const div=element('div');div.append(element('dt',name),element('dd',n));return div;}));}
 drawCounts();overview.append(counts,element('p',L(
  'Weitere lokale Daten können aktive Runden, GPS-Vermessungen, ein OpenGC-Katalog sowie importierte Handicap-Verläufe sein. Fotos können weitergeben, was auf dem Bild zu sehen ist.',
  'Other local data may include active rounds, GPS surveys, an OpenGC catalogue and imported handicap history. Photos may reveal what is shown in them.'),'muted'));
 const online=element('details');online.append(element('summary',L('Wann wird eine Online-Verbindung genutzt?','When is an online connection used?')));
 const list=element('ul');for(const [name,s] of providers()){const n=element('li');n.append(element('strong',name),document.createTextNode(': '+s));list.append(n);}
 online.append(list,element('p',L('Externe Quellenlinks und bewusstes Teilen öffnen deren jeweilige Dienste. Online-Dienste erhalten außerdem übliche Verbindungsdaten.','Opening external source links or deliberately sharing files uses those services. Online services also receive ordinary connection data.'),'muted'));
 const backup=element('details');backup.open=true;backup.append(element('summary',L('Sichern und wiederherstellen','Backup and restore')));
 backup.append(element('p',L(
  'Die vollständige JSON-Sicherung kann persönliche Angaben, Namen von Mitspielern, Fotos und GPS-Koordinaten enthalten. Sie ist nicht verschlüsselt und sollte privat bleiben. Sie enthält nicht den separat heruntergeladenen OpenGC-Katalog.',
  'The full JSON backup may contain personal details, companion names, photos and GPS coordinates. It is not encrypted and should remain private. It excludes the separately downloaded OpenGC catalogue.'),'muted'));
 const restore=element('input');restore.type='file';restore.accept='application/json,.json';restore.hidden=true;
 restore.onchange=async()=>{
  if(!restore.files?.length)return;
  const file=restore.files[0];
  try{
   if(file.size>80*1024*1024)throw Error('size');
   const preview=JSON.parse(await file.text());
   if(['golfbag-selective-v1','golfbag-anonymized-summary-v1'].includes(preview?.format)){
    msg(L('Diese Datei ist eine Teilkopie oder Zusammenfassung. Sie ersetzt bewusst keine vollständige Sicherung.','This is a partial copy or a summary. It deliberately cannot replace a full backup.'));
   }else{
    await ctx.restoreFull?.(restore);
    drawCounts();
   }
  }catch{
   msg(L('Die Datei konnte nicht als vollständige Sicherung gelesen werden.','The file could not be read as a full backup.'));
  }finally{restore.value='';}
 };
 if(ctx.backupFull)backup.append(button(L('Vollständige JSON-Sicherung speichern','Save full JSON backup'),()=>ctx.backupFull()));
 if(ctx.restoreFull)backup.append(button(L('Vollständige Sicherung wiederherstellen','Restore full backup'),()=>restore.click()),restore);
 if(ctx.mountBackupExtras){
  const more=element('div');extras=ctx.mountBackupExtras(more);backup.append(more);
 }
 const output=element('details');output.append(element('summary',L('Daten auswählen und exportieren','Select and export data')));
 output.append(element('p',L(
  'CSV und Excel sind zur Auswertung gedacht, nicht zur Wiederherstellung. Die ausgewählte JSON-Teilkopie ist ein Datenarchiv, keine vollständige Sicherung. Auch Teilkopien können persönliche Angaben und Fotos enthalten.',
  'CSV and Excel are for analysis, not restoration. The selected JSON copy is a data archive, not a full backup. Partial copies may also contain personal details and photos.'),'muted'));
 const group=element('fieldset',null,'golf-privacy-fields');
 group.append(element('legend',L('Datenbereiche','Data areas')));
 for(const id of E.keys){
  const input=element('input');input.type='checkbox';input.value=id;input.checked=id==='scorecards';input.dataset.exportArea=id;
  const row=element('label');row.append(input,document.createTextNode(label(id)));group.append(row);checks.set(id,input);
 }
 const warning=element('p',L(
  'Koordinaten und Messzeiten sind genau. Teile diese Datei nur, wenn du diese Angaben bewusst weitergeben möchtest.',
  'Coordinates and survey timestamps are exact. Only share this file if you want to disclose those details.'),'golf-privacy-warning');
 warning.hidden=true;
 group.addEventListener('change',()=>{warning.hidden=!checks.get('survey').checked;clearLink();status.textContent='';});
 output.append(group,warning);
 async function run(format){
  if(busy)return;
  const areas=selected();
  if(!areas.length){msg(L('Wähle mindestens einen Datenbereich aus.','Select at least one data area.'));return;}
  if(areas.includes('survey')&&!confirm(L(
   'Eigene GPS-Vermessungen mit genauen Koordinaten und Messzeiten in diese Datei aufnehmen?',
   'Include your GPS surveys with exact coordinates and timestamps in this file?')))return;
  clearLink();busy=true;
  try{
   const snapshot=ctx.snapshot(),owner=snapshot.profile?.id;
   const gps=areas.includes('survey')?await ctx.exportGPS?.():undefined;
   // If the profile changed during the async GPS read, discard the operation.
   if(snapshot!==ctx.snapshot()||owner!==ctx.snapshot().profile?.id)throw Error('Data changed');
   const groups=E.gather(snapshot,{...ctx.collect?.(snapshot),gps});
   const tables=areas.flatMap(k=>groups[k]);
   const base='Golfbag-'+nowDate();
   if(format==='json')download(base+'-Teildaten.json',JSON.stringify(E.selective(snapshot,areas,gps,groups),null,2),'application/json');
   else if(format==='xlsx')download(base+'.xlsx',T.xlsx(tables),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
   else if(tables.length===1)download(base+'-'+tables[0].id+'.csv',T.csv(tables[0],{locale:en()?'en':'de'}),'text/csv;charset=utf-8');
   else download(base+'-CSV.zip',T.zip(tables.map(t=>[t.id+'.csv',T.csv(t,{locale:en()?'en':'de'})])),'application/zip');
  }catch(err){
   console.error(err);msg(L('Export fehlgeschlagen. Deine gespeicherten Daten wurden nicht geändert.','Export failed. Your saved data was not changed.'));
  }finally{busy=false;}
 }
 const buttons=element('div',null,'golf-privacy-buttons');
 buttons.append(button(L('CSV exportieren','Export CSV'),()=>run('csv')),button(L('Excel exportieren (.xlsx)','Export Excel (.xlsx)'),()=>run('xlsx')),button(L('Ausgewählte JSON-Daten sichern','Save selected JSON data'),()=>run('json')));
 output.append(buttons);
 const share=element('details');share.append(element('summary',L('Datensparsam teilen','Share with less personal data')));
 share.append(element('p',L(
  'Die anonymisierte Zusammenfassung enthält nur Rundenzahlen, Besuche und grobe Schlagzahlbereiche. Keine Namen, Profile, Mitspieler, Platznamen, Daten, Fotos, Notizen oder Koordinaten. Wer deine Ergebnisse kennt, kann dich unter Umständen dennoch wiedererkennen. Prüfe die Datei vor dem Teilen.',
  'The anonymized summary contains only round and visit counts and broad score bands. No names, profiles, companions, course names, dates, photos, notes or coordinates. Someone who knows your results could still recognize you. Review the file before sharing.'),'muted'));
 share.append(button(L('Anonymisierte Zusammenfassung speichern','Save anonymized summary'),()=>download('Golfbag-anonymisiert.json',JSON.stringify(E.anonymous(ctx.snapshot()),null,2),'application/json')));
 const danger=element('details',null,'golf-privacy-danger');danger.append(element('summary',L('Persönliche Daten auf diesem Gerät löschen','Delete personal data on this device')));
 if(typeof ctx.deleteLocal==='function'){
  const phrase=L('LÖSCHEN','DELETE'),input=element('input');input.autocomplete='off';input.spellcheck=false;
  const caption=element('label',L('Zur Bestätigung „LÖSCHEN“ eingeben','Type “DELETE” to confirm'));caption.append(input);
  const go=button(L('Persönliche Daten endgültig löschen','Permanently delete personal data'),async()=>{
   if(busy||input.value.trim()!==phrase)return;
   if(!confirm(L('Persönliche Daten in dieser App auf diesem Gerät dauerhaft löschen? Bereits heruntergeladene Dateien bleiben erhalten.','Permanently delete personal data in this app on this device? Previously downloaded files remain.')))return;
   busy=true;go.disabled=true;
   try{
    if(extras?.isBusy?.()||await ctx.deleteLocal()===false)throw Error('Deletion not completed');
    clearLink();input.value='';drawCounts();msg(L('Die lokalen persönlichen Daten wurden gelöscht.','The local personal data was deleted.'));
   }catch(err){
    console.error(err);msg(L('Das Löschen konnte nicht vollständig bestätigt werden.','Deletion could not be confirmed as complete.'));
   }finally{busy=false;go.disabled=input.value.trim()!==phrase;}
  },'golf-privacy-delete');
  go.disabled=true;input.oninput=()=>go.disabled=busy||input.value.trim()!==phrase;
  danger.append(element('p',L(
   'Exportiere zuerst eine Sicherung, wenn du etwas behalten willst. Das Löschen ist nicht rückgängig zu machen. Andere Geräte, Browser, Live-/Probeversion und bereits exportierte Dateien bleiben unverändert.',
   'Save a backup first if you want to keep anything. This cannot be undone. Other devices, browsers, live/preview versions and exported files are unchanged.')),caption,go);
 }
 host.replaceChildren(head,overview,online,backup,output,share,...(ctx.deleteLocal?[danger]:[]),status,fallback);
 return Object.freeze({dispose:()=>{clearLink();extras?.clear?.();},canClose:()=>!busy&&extras?.isBusy?.()!==true});
}
function open(tile,ctx){
 if(document.getElementById('golfPrivacyDialog'))return;
 const d=element('dialog',null,'gp-personal-dialog golf-privacy-dialog');d.id='golfPrivacyDialog';d.setAttribute('aria-labelledby','golfPrivacyHeading');
 const head=element('header'),h=element('h2',L('Datenschutz und Datensicherung','Privacy and backups'));h.id='golfPrivacyHeading';
 const host=element('div');let panel;
 const close=button(L('Schließen','Close'),()=>{if(panel.canClose())d.close();});
 head.append(h,close);d.append(head,host);document.body.append(d);
 panel=mount(host,ctx);
 d.addEventListener('cancel',e=>{if(!panel.canClose())e.preventDefault();});
 d.addEventListener('close',()=>{panel.dispose();d.remove();if(tile?.isConnected)tile.focus({preventScroll:true});},{once:true});
 d.showModal();close.focus({preventScroll:true});
}
function bindApp(overrides={}){
 const settings=document.getElementById('settings');if(!settings)return;
 const existing=document.getElementById('settingsDataTile');
 const t=existing||button('',null,'home-link');t.onclick=()=>open(t,ctx);t.removeAttribute('aria-expanded');t.setAttribute('aria-haspopup','dialog');t.id='golfPrivacyTile';t.setAttribute('translate','no');
 const locale=()=>(existing?.querySelector('span')||t).textContent=L('Meine Daten und Datenschutz','My data and privacy');
 const ctx={
  snapshot:()=>data,
  collect:()=>{
   const rounds=E.ownRounds(data),history=E.ownLife(data);
   const roster=typeof golfPlayedRoster==='function'?golfPlayedRoster(rounds.map(r=>({r})),history):null;
   return {getWHS:root.golfbagWHSData,roster,scorecard:root.golfbagScorecardWHS,netScore:(r,i)=>points(r,i)?.[1],dreams:root.golfMissionDreams?.()};
  },
  backupFull:()=>backup(),
  restoreFull:el=>restore(el),
  exportGPS:()=>root.GolfbagGPSStore?.exportBackup(),
  ...overrides
 };
 const after=settings.querySelector(':scope > #golfShotPreference, :scope > h2');
 if(!existing){if(after)after.after(t);else settings.prepend(t);}
 new MutationObserver(locale).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});locale();
 return t;
}
root.GolfPrivacyCenter=Object.freeze({mount,open,bindApp});
})(globalThis);
