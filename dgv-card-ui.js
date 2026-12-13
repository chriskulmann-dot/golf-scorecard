/* Local scorecard import. Never uploads photos or PDF contents. */
(()=>{
'use strict';
const C=globalThis.GolfbagDGVCard, grid=document.getElementById('settingsTiles');
if(!grid||!C)return;
const L=(de,en)=>document.documentElement.lang==='en'?en:de;
const $el=(tag,text='',attrs={})=>{const n=document.createElement(tag);n.textContent=text;for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;};
const btn=text=>$el('button',text,{type:'button'});
const root=new URL('./',location.href),assets=new URL('__dgv_tools/',root),toolsCache='golfbag-dgv-tools-v1',inboxCache='golfbag-dgv-share-v1';
const asset=name=>new URL(name,assets).href;
const dialog=$el('dialog','',{id:'dgvCardDialog',translate:'no','aria-labelledby':'dgvCardTitle'});document.body.append(dialog);
const launcher=btn('');launcher.id='dgvCardLaunch';launcher.className='secondary';
launcher.onclick=()=>open();
function attachLaunch(){
  const parent=document.getElementById('dgvImportGroup');
  if(parent&&!launcher.isConnected)parent.insertBefore(launcher,parent.children[2]||null);
  launcher.textContent=L('📷 Einzelne Golf.de-Scorekarte importieren','📷 Import a Golf.de scorecard');
}
attachLaunch();
window.addEventListener('DOMContentLoaded',attachLaunch,{once:true});
new MutationObserver(attachLaunch).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
let shared=null;
function status(el,de,en){el.textContent=L(de,en);}
async function readyCache(){
  await navigator.serviceWorker.ready;
  if(navigator.serviceWorker.controller)return caches.open(toolsCache);
  throw Error('control');
}
async function installTools(out){
  const cache=await readyCache();
  let progress=0;
  const total=DGV_CARD_ASSETS.reduce((a,v)=>a+v[3],0);
  for(const [name,url,sha,size] of DGV_CARD_ASSETS){
    if(!await cache.match(asset(name))){
      const response=await fetch('https://cdn.jsdelivr.net/npm/'+url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(35000)});
      if(!response.ok)throw Error('download');
      const bytes=await response.arrayBuffer(),hash=await crypto.subtle.digest('SHA-256',bytes);
      if(bytes.byteLength!==size||Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')!==sha)throw Error('integrity');
      await cache.put(asset(name),new Response(bytes,{headers:{'Content-Type':name.endsWith('.gz')?'application/gzip':'text/javascript; charset=UTF-8'}}));
    }
    progress+=size;
    status(out,'Offline-Paket: '+Math.floor(100*progress/total)+' %','Offline pack: '+Math.floor(100*progress/total)+'%');
  }
}
async function installed(){
  const cache=await caches.open(toolsCache);
  return (await Promise.all(DGV_CARD_ASSETS.map(x=>cache.match(asset(x[0]))))).every(Boolean);
}
let scriptPromise=null;
function loadTesseract(){
  return scriptPromise||=(new Promise((resolve,reject)=>{
    const script=$el('script','',{src:asset('tesseract.min.js')});
    script.onload=()=>globalThis.Tesseract?resolve(globalThis.Tesseract):reject(Error('ocr script'));
    script.onerror=()=>{script.remove();reject(Error('ocr script'));};
    document.head.append(script);
  })).catch(e=>{scriptPromise=null;throw e;});
}
function ocrLines(tsv){
  const rows=new Map();
  for(const line of (tsv||'').split('\n')){
    const c=line.split('\t');
    if(c[0]!=='5'||!c[11]?.trim())continue;
    const y=+c[7]+ +c[9]/2;
    // Tesseract often splits columns into separate blocks. Reunite only same-baseline tokens.
    const key=[...rows.keys()].find(k=>Math.abs(k-y)<=Math.max(4,+c[9]*.38))??y;
    if(!rows.has(key))rows.set(key,[]);
    rows.get(key).push({x:+c[6],w:+c[8],h:+c[9],text:c[11]});
  }
  return [...rows].sort((a,b)=>a[0]-b[0]).map(v=>v[1]);
}
function pdfLines(items){
  const rows=new Map();
  for(const item of items){
    if(!item.str?.trim()||!item.transform)continue;
    const [,,,,x,y]=item.transform,key=[...rows.keys()].find(k=>Math.abs(k-y)<2)??y;
    if(!rows.has(key))rows.set(key,[]);
    rows.get(key).push({x,w:item.width,h:item.height,text:item.str});
  }
  return [...rows].sort((a,b)=>b[0]-a[0]).map(v=>v[1]);
}
async function readImage(image,out){
  const T=await loadTesseract();
  let timer,worker,aborted=false;
  const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{aborted=true;reject(Error('ocr timeout'));},45000);});
  const run=async()=>{
    worker=await T.createWorker('deu',1,{
      workerBlobURL:false,workerPath:asset('worker.min.js'),corePath:asset('tesseract-core-lstm.wasm.js'),
      langPath:assets.href.replace(/\/$/,''),cacheMethod:'none',logger:m=>{
        if(!aborted&&m.status==='recognizing text')status(out,'Texterkennung: '+Math.floor(m.progress*100)+' %','Recognizing text: '+Math.floor(m.progress*100)+'%');
      },errorHandler:()=>{}
    });
    try{
      if(aborted)throw Error('ocr timeout');
      await worker.setParameters({tessedit_pageseg_mode:T.PSM.SINGLE_BLOCK,preserve_interword_spaces:'1'});
      const {data:r}=await worker.recognize(image,{}, {text:true,tsv:true});
      const layout=C.layoutText(ocrLines(r.tsv));
      return {layout,text:r.text,confidence:r.confidence};
    }finally{if(worker)await worker.terminate();}
  };
  try{return await Promise.race([run(),deadline]);}
  finally{clearTimeout(timer);if(aborted&&worker)await worker.terminate();}

}
async function prepareImage(file){
  const image=await createImageBitmap(file);
  try{
    const scale=Math.min(1,2600/Math.max(image.width,image.height));
    const canvas=$el('canvas');canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
    const ctx=canvas.getContext('2d',{alpha:false});ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);return canvas;
  }finally{image.close();}
}
async function typeOf(file){
  if(!file?.size||file.size>20_000_000)throw Error('size');
  const sig=new Uint8Array(await file.slice(0,8).arrayBuffer());
  if(sig[0]===137&&sig[1]===80&&sig[2]===78&&sig[3]===71)return 'png';
  if(sig[0]===255&&sig[1]===216&&sig[2]===255)return 'jpeg';
  if(String.fromCharCode(...sig.slice(0,5))==='%PDF-')return 'pdf';
  throw Error('type');
}
async function getShared(id){
  if(!/^\d{13}-[0-9a-f-]{36}$/i.test(id))return null;
  const key=new URL('__dgv_inbox/'+id,root),stamp=Number(id.slice(0,13));key.searchParams.set('t',String(stamp));
  const cache=await caches.open(inboxCache),res=await cache.match(key);
  if(!res)return null;
  await cache.delete(key);
  if(Date.now()-stamp>3600000)return null;
  return new File([await res.blob()],decodeURIComponent(res.headers.get('X-Filename')||'Scorecard'),{type:res.headers.get('Content-Type')});
}
const fieldSpec=()=>[
 ['club',L('Golfplatz*','Course*'),'text'],['date',L('Spieldatum*','Playing date*'),'date'],
 ['event',L('Turniername','Tournament'),'text'],['tee',L('Abschlag','Tee'),'text'],['country',L('Land','Country'),'text'],
 ['hcp',L('HCPI am Spieltag','Playing-day Handicap Index'),'decimal'],['cr','Course Rating','decimal'],['slope','Slope','numeric'],
 ['ph',L('Spielhandicap (PH)','Playing handicap (PH)'),'numeric'],['gbe',L('GBE gesamt laut Karte','Total adjusted gross shown'),'numeric'],
 ['roundType',L('Rundenart','Round type'),'select']
];
function open(initial=null,shareError=false){
  if(dialog.open)return;
  let picked=initial??shared,processing=false,draft=null,owner=null,checked=false;
  dialog.replaceChildren();
  const heading=$el('h2',L('Golf.de-Scorekarte importieren','Import a Golf.de scorecard'),{id:'dgvCardTitle'});
  const close=btn(L('Schließen','Close'));close.className='secondary';
  close.onclick=()=>{if(!processing)dialog.close();};
  dialog.oncancel=e=>{if(processing)e.preventDefault();};
  dialog.onclose=()=>{image.removeAttribute('src');raw.replaceChildren();};
  const intro=$el('p',L('In Golf.de eine einzelne Scorekarte öffnen und als Datei oder Screenshot teilen. Du kannst sie auch hier auswählen. Bilder und PDFs bleiben auf deinem Gerät.','Open an individual scorecard in Golf.de and share a file or screenshot. You can also select it here. Images and PDFs stay on your device.'));
  const pack=btn(L('Offline-Paket laden (ca. 7 MB)','Download offline pack (about 7 MB)'));
  const label=$el('label',L('Scorekarte (PNG, JPEG oder PDF)','Scorecard (PNG, JPEG or PDF)'));
  const file=$el('input','',{type:'file',accept:'.png,.jpg,.jpeg,.pdf,image/png,image/jpeg,application/pdf',id:'dgvCardFile'});label.append(file);
  const source=$el('p','',{class:'dgv-file-name'});source.textContent=picked?.name||'';
  const pageLabel=$el('label',L('PDF-Seite (eine Scorekarte pro Seite)','PDF page (one scorecard per page)'));
  const pageNo=$el('input','',{type:'number',value:'1',min:'1',step:'1',inputmode:'numeric',id:'dgvCardPage'});pageLabel.append(pageNo);
  pageLabel.hidden=!/pdf$/i.test(picked?.name??'')&&picked?.type!=='application/pdf';
  const inspect=btn(L('Automatisch erkennen','Recognize automatically')),manual=btn(L('Manuell erfassen','Enter manually'));
  const out=$el('p','',{role:'status',id:'dgvCardStatus'}),editor=$el('section','',{id:'dgvCardEditor'});
  const original=$el('details');original.hidden=true;
  original.append($el('summary',L('Original und erkannten Text ansehen','View source and recognized text')));
  const image=$el('img','',{alt:L('Original-Scorekarte','Original scorecard'),loading:'lazy'});
  const raw=$el('pre');original.append(image,raw);
  const updateFile=()=>{
    if(!file.files?.[0])return;
    picked=file.files[0];source.textContent=picked.name;draft=null;editor.replaceChildren();
    pageLabel.hidden=!/pdf$/i.test(picked.name)&&picked.type!=='application/pdf';original.hidden=true;
    out.textContent='';
  };
  file.onchange=updateFile;
  const updatePack=async()=>{if(await installed())pack.textContent=L('✓ Offline-Paket bereit','✓ Offline pack ready')};
  updatePack().catch(()=>{});
  function busy(v){
    processing=v;
    for(const b of [pack,inspect,manual,close,file,pageNo])b.disabled=v;
  }
  pack.onclick=async()=>{
    busy(true);try{await installTools(out);await updatePack();status(out,'Erkennung ist jetzt auch ohne Internet verfügbar.','Recognition is now available without an internet connection.');}
    catch(e){status(out,e.message==='control'?'Probeversion neu öffnen und es erneut versuchen.':'Offline-Paket nicht vollständig geladen. Gehe online und versuche es erneut.','Could not install the offline pack. Reopen the preview app online and retry.');}
    finally{busy(false);}
  };
  const renderOriginal=(canvas,text)=>{
    image.hidden=!canvas;
    if(canvas)image.src=canvas.toDataURL('image/jpeg',.8);else image.removeAttribute('src');
    raw.textContent=text||'';original.hidden=!canvas&&!text;
  };
  inspect.onclick=async()=>{
    if(!picked){status(out,'Bitte eine Datei auswählen.','Select a file first.');return;}
    if(!await installed()){status(out,'Bitte einmal online „Offline-Paket laden“ antippen. Die manuelle Eingabe ist schon verfügbar.','Tap “Download offline pack” once while online. Manual entry is already available.');return;}
    busy(true);editor.replaceChildren();draft=null;const expected=data.profile?.id;
    try{
      const kind=await typeOf(picked),ref=C.historyFor(data,expected);
      let decoded,display='',canvas=null;
      status(out,'Scorekarte wird lokal gelesen …','Reading the scorecard locally …');
      let quality=null;
      if(kind==='pdf'){
        const PDF=await import(asset('pdf.min.mjs'));PDF.GlobalWorkerOptions.workerSrc=asset('pdf.worker.min.mjs');
        const task=PDF.getDocument({data:new Uint8Array(await picked.arrayBuffer()),isEvalSupported:false,disableFontFace:true,enableXfa:false});
        try{
          const pdf=await task.promise,n=Number(pageNo.value);
          if(!Number.isInteger(n)||n<1||n>pdf.numPages){status(out,'Bitte eine PDF-Seite von 1 bis '+pdf.numPages+' wählen.','Choose a PDF page from 1 to '+pdf.numPages+'.');return;}
          const page=await pdf.getPage(n),txt=await page.getTextContent();
          const layout=C.layoutText(pdfLines(txt.items));decoded=C.decode(layout,ref);display=layout;
          const originalView=page.getViewport({scale:1}),view=page.getViewport({scale:Math.min(3,2000/Math.max(originalView.width,originalView.height))});
          canvas=$el('canvas');canvas.width=Math.ceil(view.width);canvas.height=Math.ceil(view.height);
          await page.render({canvasContext:canvas.getContext('2d',{alpha:false}),viewport:view}).promise;
          if(!decoded.draft.holes.some(h=>h.strokes!=null)){
            const ocr=await readImage(canvas,out);quality=ocr.confidence;display=ocr.layout||ocr.text||display;
            const fromImage=C.decode(display,ref);
            if(fromImage.draft.holes.length||!decoded.draft.holes.length)decoded=fromImage;
          }
        }finally{await task.destroy();}
      }else{
        canvas=await prepareImage(picked);const r=await readImage(canvas,out);quality=r.confidence;
        const laid=C.decode(r.layout,ref),plain=C.decode(r.text,ref);
        // The coordinate-based parse is preferred. Do not fall back to rows that would shift after a gap.
        decoded=laid.draft.holes.length||laid.ambiguous?laid:plain;display=r.layout||r.text;
      }
      if(data.profile?.id!==expected)throw Error('profile');
      renderOriginal(canvas,display);
      const d=decoded.draft,recognized=d.holes.filter(h=>h.strokes!=null).length;
      start(d,expected);
      if(recognized&&!decoded.ambiguous)status(out,recognized+' Lochscores vorgeschlagen. '+(quality!=null&&quality<70?'Die Texterkennung war unsicher. ':'')+'Bitte mit dem Original vergleichen.',recognized+' hole scores suggested. '+(quality!=null&&quality<70?'Recognition confidence was low. ':'')+'Compare with the original before saving.');
      else status(out,'Keine eindeutigen Lochscores erkannt. Prüfe, ob im PDF eine andere Seite die Scorekarte enthält, oder trage die Werte unten ein.','No unambiguous hole scores found. Try the scorecard page in the PDF or enter values below.');
    }catch(e){
      status(out,e.message==='size'?'Die Datei muss kleiner als 20 MB sein.':e.message==='type'?'Nur PNG, JPEG oder PDF werden unterstützt.':'Die Datei konnte nicht automatisch gelesen werden. Du kannst die Werte manuell erfassen.',
        e.message==='size'?'The file must be under 20 MB.':e.message==='type'?'Only PNG, JPEG or PDF is supported.':'Could not read the file automatically. You can enter values manually.');
    }finally{busy(false);}
  };
  manual.onclick=async()=>{
    if(picked){
      try{
        const kind=await typeOf(picked);
        if(kind!=='pdf')renderOriginal(await prepareImage(picked),'');
      }catch{}
    }
    if(!draft)start(C.decode('').draft,data.profile?.id);
  };
  function matchFields(target){
    const fields=C.candidate(draft,C.historyFor(data,owner));if(!fields||!Object.keys(fields).length)return false;
    for(const [k,v] of Object.entries(fields)){
      // Numeric plus-Handicap from an archive is stored as negative; show it as entered.
      draft[k]=k==='hcp'&&typeof v==='number'&&v<0?'+'+Math.abs(v):v;
    }
    return true;
  }
  function start(d,profile){
    draft=d;owner=profile;checked=false;
    const numbers=d.holes.map(h=>h.no);
    let layout=numbers.length&&numbers.every(n=>n>=10)?'back':numbers.length&&numbers.every(n=>n<=9)?'front':'18';
    // A partial crop never asserts a 9-hole round. User must choose the actual layout.
    if(numbers.length<9)layout='18';
    const reshape=side=>{
      const old=new Map(draft.holes.map(h=>[h.no,h])),offset=side==='back'?9:0,n=side==='18'?18:9;
      draft.holes=Array.from({length:n},(_,i)=>old.get(i+offset+1)||C.newHole(i+offset+1));
    };
    reshape(layout);
    const filled=matchFields();
    const draw=(matched=filled)=>{
      editor.replaceChildren();
      editor.append($el('h3',L('Vorschau und Korrektur','Review and edit')));
      if(matched)editor.append($el('p',L('Fehlende Kopfdaten wurden aus einem eindeutigen lokalen Treffer vorgeschlagen. Bitte ebenfalls prüfen.','Missing details were suggested from an unambiguous local match. Review those too.'),{class:'dgv-notice'}));
      const head=$el('div','',{class:'dgv-inputs'});
      function input(lbl,k,kind){
        const wrap=$el('label',lbl),v=draft[k]??'';
        let e;
        if(kind==='select'){
          e=$el('select');
          for(const [x,txt] of [['',L('Nicht festgelegt','Not specified')],['tournament',L('Turnier','Tournament')],['rpr','RPR'],['casual',L('Privat / nicht vorgabewirksam','Casual / non-qualifying')]])e.append($el('option',txt,{value:x}));
        }else e=$el('input','',{type:kind==='date'?'date':'text',inputmode:['decimal','numeric'].includes(kind)?kind:'text',maxlength:'160'});
        e.dataset.field=k;e.value=v;wrap.append(e);e.oninput=()=>{draft[k]=e.value.trim();refresh(true);};return wrap;
      }
      for(const [key,l,kind] of fieldSpec())head.append(input(l,key,kind));
      const layoutLabel=$el('label',L('Gespielte Bahnen','Holes played'));
      const select=$el('select','',{id:'dgvCardLayout'});
      for(const [key,label] of [['18','1–18'],['front','1–9'],['back','10–18']])select.append($el('option',label,{value:key}));
      select.value=layout;
      select.onchange=()=>{
        const old=draft.holes.filter(h=>Object.entries(h).some(([k,v])=>k!=='no'&&v!=null&&v!==''));
        const begin=select.value==='back'?10:1,end=select.value==='front'?9:18;
        if(old.some(h=>h.no<begin||h.no>end)&&!confirm(L('Werte außerhalb der gewählten Bahnen aus der Vorschau entfernen?','Remove values outside the selected holes from the preview?'))){select.value=layout;return;}
        layout=select.value;reshape(layout);checked=false;draw(matched);
      };
      layoutLabel.append(select);head.append(layoutLabel);editor.append(head);
      const match=btn(L('Mit DGV-Verlauf und Archiv abgleichen','Match DGV history and archive'));
      match.className='secondary';match.onclick=()=>{
        checked=false;
        if(matchFields())draw(true);else status(out,'Keine eindeutig zuordenbaren fehlenden Kopfdaten gefunden.','No unambiguous match for missing details was found.');
      };
      editor.append(match,$el('p',L('SI = Bahn-Vorgabe 1–18. Vorgabeschläge = erhaltene Schläge. GBE ist keine tatsächliche Schlagzahl. Nur ein ausdrücklich erkanntes X steht für „aufgehoben“.','SI = hole stroke index (1–18). Handicap strokes are strokes received. Adjusted gross is not an actual stroke count. Only an explicit X denotes a pick-up.')));
      const table=$el('table','',{class:'dgv-hole-table'}),th=$el('thead'),hr=$el('tr');
      const cols=[['par','Par'],['si','SI'],['strokes',L('Schläge','Strokes')],['allowance',L('Vorg.-Schl.','Hcp strokes')],['adjusted','GBE']];
      hr.append($el('th',L('Bahn','Hole'),{scope:'col'}));for(const [,l] of cols)hr.append($el('th',l,{scope:'col'}));th.append(hr);table.append(th);
      const tb=$el('tbody');
      for(const h of draft.holes){
        const tr=$el('tr');tr.append($el('th',String(h.no),{scope:'row'}));
        for(const [k,l] of cols){
          const td=$el('td'),i=$el('input','',{type:'text',maxlength:'3',inputmode:k==='strokes'?'text':'numeric','aria-label':L('Bahn ','Hole ')+h.no+' '+l,
            'data-hole':String(h.no),'data-cell':k,placeholder:'–'});
          i.value=h[k]??'';i.oninput=()=>{h[k]=i.value.trim();refresh(true);};td.append(i);tr.append(td);
        }tb.append(tr);
      }table.append(tb);editor.append(table);
      const warn=$el('p','',{role:'status',id:'dgvCardPlan'}),confirmLabel=$el('label',L('Ich habe die Werte geprüft und die Karte gehört zu meinem Profil.','I reviewed the values and this scorecard belongs to my profile.'),{class:'dgv-check'});
      const tick=$el('input','',{type:'checkbox',id:'dgvCardReviewed'});tick.checked=checked;confirmLabel.prepend(tick);
      const save=btn(L('Geprüfte Scorekarte speichern','Save reviewed scorecard'));save.id='dgvCardSave';
      editor.append(warn,confirmLabel,save);
      const codeText=code=>({
        required:L('Golfplatz und Spieldatum fehlen oder sind ungültig.','Course or playing date is missing or invalid.'),
        layout:L('Bitte die richtigen gespielten Bahnen auswählen.','Select the correct holes played.'),
        scores:L('Mindestens ein tatsächlicher Lochscore oder ein ausdrückliches X fehlt.','Enter at least one actual hole score or an explicit X.'),
        indices:L('Die Bahn-Vorgaben (SI) enthalten doppelte Werte.','The stroke indices contain duplicates.'),
        number:L('Mindestens ein Wert liegt außerhalb des gültigen Bereichs.','At least one value is outside its valid range.'),
        profile:L('Bitte zuerst ein eigenes Profil anlegen und den Import neu öffnen.','Set up your own profile, then reopen the import.'),
        conflict:L('Ähnliche Runde mit abweichenden Daten oder mehrere Treffer. Nichts wird überschrieben. Prüfe Datum, Platz und Lochwerte.','A similar round differs, or there are multiple matches. Nothing will be overwritten. Check date, course and hole results.'),
        duplicate:L('Die Scorekarte ist bereits vorhanden. Es werden keine Daten geändert.','The scorecard is already in the archive. No data will be changed.'),
        add:L('Eine neue Scorekarte wird zum Archiv hinzugefügt. Fehlende Werte bleiben leer.','One new scorecard will be added. Missing values stay blank.')
      }[code]);
      function refresh(reset=false){
        if(reset){checked=false;tick.checked=false;}
        const plan=C.plan(draft,data,owner),valid=['add','merge'].includes(plan.code);
        const missing=['tee','cr','slope','hcp'].some(k=>draft[k]===''||draft[k]==null)||draft.holes.some(h=>!h.par||!h.si||!h.strokes);
        warn.textContent=(plan.code==='merge'?L(plan.count+' fehlende Lochscores werden ergänzt; alle anderen Daten bleiben unverändert.',plan.count+' missing hole scores will be filled; all other data stays unchanged.'):codeText(plan.code))+
          (valid&&missing?' '+L('Unvollständige Angaben sind mit „–“ markiert. Eine Handicap-Auswertung ist möglicherweise nicht möglich.','Missing fields are marked “–”. A handicap calculation may not be possible.'):'');
        save.disabled=!valid||!checked;
        return plan;
      }
      tick.onchange=()=>{checked=tick.checked;refresh();};
      save.onclick=()=>{
        const p=refresh();if(!checked||!['add','merge'].includes(p.code))return;
        const current=localStorage.getItem('golfExperience1');
        if(current){
          try{
            const stored=JSON.parse(current);
            if(JSON.stringify(stored.archive)!==JSON.stringify(data.archive)||stored.profile?.id!==owner){status(out,'Archiv oder Profil wurde geändert. App neu öffnen und erneut prüfen.','Archive or profile changed. Reopen the app and review again.');return;}
          }catch{status(out,'Datensicherung konnte nicht gelesen werden. Nichts gespeichert.','Could not verify stored data. Nothing saved.');return;}
        }
        const next={...data,archive:p.code==='add'?[p.row,...data.archive]:data.archive.map(r=>r===p.target?p.row:r)};
        try{
          localStorage.setItem('golfExperience1',JSON.stringify(next));data=next;
        }catch{status(out,'Kein Speicherplatz vorhanden. Nichts geändert.','Not enough storage. Nothing was changed.');return;}
        if(typeof golfBackupUI==='function')try{golfBackupUI();}catch{}
        draft=null;editor.replaceChildren();shared=null;picked=null;file.value='';source.textContent='';original.hidden=true;image.removeAttribute('src');raw.replaceChildren();
        status(out,p.code==='add'?'Scorekarte gespeichert.':'Fehlende Einzelschläge ergänzt.',p.code==='add'?'Scorecard saved.':'Missing hole scores filled.');
      };
      refresh();
    };
    draw();
  }
  if(shareError)status(out,'Keine gültige Datei empfangen. Wähle eine PNG-, JPEG- oder PDF-Datei aus.','No supported file received. Choose a PNG, JPEG or PDF.');
  else if(picked)status(out,'Datei empfangen. Du kannst sie jetzt erkennen lassen oder manuell eingeben.','File received. You can recognize it now or enter it manually.');
  dialog.append($el('div','',{class:'dgv-dialog-top'}),intro,pack,label,source,pageLabel,inspect,manual,out,original,editor);
  dialog.firstChild.append(heading,close);dialog.showModal();
}
(async()=>{
  const url=new URL(location.href),id=url.searchParams.get('dgv-file');
  if(!id)return;
  url.searchParams.delete('dgv-file');history.replaceState(history.state,'',url);
  try{shared=await getShared(id);}catch{}
  open(shared,!shared);
})();
})();
