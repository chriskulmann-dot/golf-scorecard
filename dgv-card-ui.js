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
const launcher=btn(''),courseLauncher=btn(''),generalLauncher=btn('');launcher.id='dgvCardLaunch';launcher.className=courseLauncher.className='secondary';courseLauncher.id='dgvPhotoCourseLaunch';generalLauncher.id='dgvPhotoGeneralLaunch';generalLauncher.className='dgv-home-import';
const launcherIcon=$el('span','',{class:'dgv-home-icon','aria-hidden':'true'});
launcherIcon.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6l1.6-2h4.8L16 6h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"/><circle cx="12" cy="13" r="3.2"/></svg>';
const launcherTitle=$el('b'),launcherHint=$el('small'),launcherCopy=$el('span','',{class:'dgv-home-copy'});
launcherCopy.append(launcherTitle,launcherHint);generalLauncher.append(launcherIcon,launcherCopy,$el('span','›',{class:'dgv-home-arrow','aria-hidden':'true'}));
launcher.onclick=()=>open();courseLauncher.onclick=()=>open(null,false,true);generalLauncher.onclick=()=>open(null,false,false,true);
function attachLaunch(){
  const parent=document.getElementById('dgvImportGroup');
  if(parent&&!launcher.isConnected)parent.insertBefore(launcher,parent.children[2]||null);
  launcher.textContent=L('📷 Einzelne Golf.de-Scorekarte importieren','📷 Import a Golf.de scorecard');
  const place=document.getElementById('editClub')?.closest('label');
  if(place&&!courseLauncher.isConnected)place.before(courseLauncher);
  courseLauncher.textContent=L('📷 Scorekarte für einen Golfplatz einlesen','📷 Read a scorecard for a course');
  const homeGrid=document.getElementById('homePlay')?.closest('.home-grid');
  if(homeGrid&&!generalLauncher.isConnected)homeGrid.append(generalLauncher);
  launcherTitle.textContent=L('Scorekarte importieren','Import a scorecard');
  launcherHint.textContent=L('Foto, Screenshot oder PDF auswählen','Choose a photo, screenshot or PDF');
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
    rows.get(key).push({x:+c[6],w:+c[8],h:+c[9],y,text:c[11]});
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
function lightInk(image,dark=false,strict=false){
  const canvas=$el('canvas');canvas.width=image.width;canvas.height=image.height;
  const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
  ctx.drawImage(image,0,0);
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height),a=pixels.data;
  for(let i=0;i<a.length;i+=4){
    const r=a[i],g=a[i+1],b=a[i+2],low=Math.min(r,g,b),high=Math.max(r,g,b);
    // White digits over the course photo and coloured score badges.
    const ink=Math.max(0,Math.min(255,dark?(125-high)*6:(low-140)*4-(high-low)*2));
    a[i]=a[i+1]=a[i+2]=strict?(low>=213&&high-low<32?0:255):255-ink;
  }
  ctx.putImageData(pixels,0,0);
  return canvas;
}
async function readHole19Digits(worker,T,mask,guides,printed,hole19){
  await worker.setParameters({tessedit_pageseg_mode:T.PSM.SINGLE_WORD,tessedit_char_whitelist:'0123456789X'});
  const checks={...printed},holes=[],canvas=$el('canvas');
  canvas.width=112;canvas.height=100;
  const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
  const cell=async(g,x,total)=>{
    ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
    const width=g.step*(total?.64:.42),height=g.pitch*(total?.77:.65);
    ctx.drawImage(mask,x-width/2,g.y-height/2,width,height,19,15,74,70);
    const image=ctx.getImageData(30,25,52,50).data;
    let ink=0;for(let i=0;i<image.length;i+=4)if(image[i]<128)ink++;
    if(ink<20||ink>image.length/8)return null; // A blank or featureless cell is not a digit.
    const {data:r}=await worker.recognize(canvas,{}, {text:true,tsv:true});
    const raw=r.text.trim();
    if(!total&&raw==='X')return 'X';
    return C.num(raw,total?g.n:1,total?g.n*99:99,true);
  };
  for(const g of guides){
    for(let i=0;i<g.n;i++)holes.push({...C.newHole(g.start+i),strokes:await cell(g,g.origin+i*g.step,false)});
    const key=g.n===18?'total':g.start===1?'front':'back';
    if(g.totalX!=null&&checks[key]==null){
      const n=await cell(g,g.totalX,true);
      if(n!=null)checks[key]=n;
    }
  }
  return {holes,hole19Checks:checks,hole19};
}
async function readHole19Overview(worker,T,mask,hole19,printed,image){
  const {width:w,height:h}=mask;
  const f=C.hole19OverviewFrame(mask.getContext('2d').getImageData(0,0,w,h).data,w,h);
  if(!f||hole19?.count!==18)return null;
  const {left,top,second,pitch,divider}=f,step=(divider-left)/9.42,origin=left+step*.77;
  const crisp=lightInk(image,false,true);
  const canvas=$el('canvas');canvas.width=128;canvas.height=88;
  const ctx=canvas.getContext('2d',{alpha:false});
  const recognize=async(x,y,width,height,source=crisp)=>{
    ctx.fillStyle='white';ctx.fillRect(0,0,128,88);
    const scale=Math.min(96/width,59/height);
    ctx.drawImage(source,x-width/2,y-height/2,width,height,(128-width*scale)/2,(88-height*scale)/2,width*scale,height*scale);
    const {data:r}=await worker.recognize(canvas,{}, {text:true,tsv:true});
    return r.text.trim();
  };
  await worker.setParameters({tessedit_pageseg_mode:T.PSM.SINGLE_LINE,tessedit_char_whitelist:'0123456789X'});
  const {mode,...hole19Checks}=printed,holes=[],net=[];
  for(const [row,y] of [top,second].entries()){
    let labels=0;
    for(let i=0;i<9;i++){
      const no=row*9+i+1;
      const label=await recognize(origin+step*i,y+pitch*.25,step*.42,pitch*.188);
      if(label===String(no))labels++;
    }
    if(labels<7)return null;
    for(let i=0;i<9;i++){
      const x=origin+step*i,center=y+pitch*.645;
      let raw=await recognize(x,center,step*.32,pitch*.215);
      if(!/^(?:[1-9]\d?|X)$/.test(raw))raw=await recognize(x,center,step*.34,pitch*.215,mask);
      holes.push({...C.newHole(row*9+i+1),strokes:raw==='X'?'X':C.num(raw,1,99,true)});
    }
    const subtotal=await recognize(divider+step*.50,y+pitch*.50,step*.58,pitch*.30);
    const n=C.num(subtotal,9,891,true);
    if(n!=null)hole19Checks[row?'back':'front']=n;
    const points=await recognize(divider+step*.96,y+pitch*.325,step*.44,pitch*.20);
    net.push(C.num(points,0,99,true));
  }
  if(hole19Checks.total==null&&hole19.gross!=null)hole19Checks.total=hole19.gross;
  if(net.every(n=>n!=null)&&hole19Checks.net==null&&hole19Checks.front!=null&&hole19Checks.back!=null){
    // The small raised subtotals on Hole19's Stableford design are points.
    if(mode)hole19Checks.net=net[0]+net[1];
  }
  return {holes,hole19Checks,hole19};
}
async function readImage(image,out,history=[]){
  const T=await loadTesseract();
  let timer,worker,aborted=false;
  const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{aborted=true;reject(Error('ocr timeout'));},65000);});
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
      const read=async input=>{
        const {data:r}=await worker.recognize(input,{}, {text:true,tsv:true});
        const rows=ocrLines(r.tsv);
        return {rows,layout:C.layoutText(rows),text:r.text,confidence:r.confidence};
      };
      const primary=await read(image);
      const decoded=C.decode(primary.layout,history);
      const branded=C.hole19Brand(primary.text)||C.hole19Brand(primary.layout)||Boolean(decoded.draft.hole19);
      const bestGrid=v=>C.hole19Grid(v.rows,v.text,branded);
      const grids=[bestGrid(primary)];
      const valid=grid=>grid&&grid.holes.length===(grid.hole19?.count??decoded.draft.hole19?.count??18)&&
        grid.holes.every(h=>h.strokes!=null)&&!C.hole19Review(grid).some(x=>x.mismatch);
      if(!valid(grids[0])&&(branded||!decoded.draft.holes.some(h=>h.strokes!=null))){
        try{
          await worker.setParameters({tessedit_pageseg_mode:T.PSM.SPARSE_TEXT});
          const mask=lightInk(image);
          const sparse=await read(image),light=await read(mask);
          const known=branded||C.hole19Brand(sparse.text)||C.hole19Brand(light.text);
          grids.push(...[primary,sparse,light].map(v=>C.hole19Grid(v.rows,v.text,known)));
          if(known&&!grids.some(valid)){
            const guides=[primary,sparse,light].map(v=>C.hole19Guides(v.rows)).sort((a,b)=>b.length-a.length||
              b.reduce((n,g)=>n+g.rank,0)-a.reduce((n,g)=>n+g.rank,0))[0];
            const printed={...C.hole19Totals(light.text),...C.hole19Totals(sparse.text),...C.hole19Totals(primary.text)};
            const hole19=[decoded.draft.hole19,...[primary,sparse,light].flatMap(v=>[C.decode(v.layout,history).draft.hole19,C.decode(v.text,history).draft.hole19])].filter(Boolean).sort((a,b)=>Number(b.gross!=null)-Number(a.gross!=null))[0];
            if(hole19){
              const mode=[primary,sparse,light].some(v=>/\b(?:stbford|stableford)\b/i.test(v.text));
              grids.push(await readHole19Overview(worker,T,mask,hole19,{...printed,mode},image));
            }
            if(guides.length&&!grids.some(valid)){
              let focused=await readHole19Digits(worker,T,mask,guides,printed,hole19);
              grids.push(focused);
              if(!valid(focused))grids.push(await readHole19Digits(worker,T,lightInk(image,true),guides,printed,hole19));
            }
          }
        }catch{/* Keep the first reading if a secondary pass failed. */}
      }
      return {...primary,grid:C.pickHole19Grid(grids)};
    }finally{if(worker)await worker.terminate();}
  };
  try{return await Promise.race([run(),deadline]);}
  finally{clearTimeout(timer);if(aborted&&worker)await worker.terminate();}

}
function mergeHole19(decoded,grid){
  if(!grid)return decoded;
  const d=decoded.draft,holes=new Map(d.holes.map(h=>[h.no,h]));
  for(const h of grid.holes){
    const before=holes.get(h.no)||C.newHole(h.no);
    holes.set(h.no,{...before,par:before.par??h.par,si:before.si??h.si,strokes:h.strokes});
  }
  const checks={...grid.hole19Checks};
  if(checks.total==null&&d.hole19?.gross!=null)checks.total=d.hole19.gross;
  if(grid.hole19&&!d.hole19)Object.assign(d,{hole19:grid.hole19,club:grid.hole19.club,tee:grid.hole19.tee});
  if(!d.club&&grid.club)d.club=grid.club;
  if(!d.date&&grid.date)d.date=grid.date;
  return {draft:{...d,holes:[...holes.values()].sort((a,b)=>a.no-b.no),hole19Checks:checks},ambiguous:false};
}
async function prepareImage(file){
  const image=await createImageBitmap(file);
  try{
    const scale=Math.min(1,2600/Math.max(image.width,image.height));
    const canvas=$el('canvas');canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
    // Transparent Hole19 cards may contain light digits with no backdrop.
    const sample=$el('canvas');sample.width=sample.height=128;
    const read=sample.getContext('2d',{willReadFrequently:true});
    read.drawImage(image,0,0,128,128);
    const a=read.getImageData(0,0,128,128).data;
    let clear=0,light=0,dark=0;
    for(let i=0;i<a.length;i+=4){
      if(a[i+3]<32)clear++;
      else if(a[i+3]>100){if((a[i]+a[i+1]+a[i+2])/3>145)light++;else dark++;}
    }
    const ctx=canvas.getContext('2d',{alpha:false});
    ctx.fillStyle=clear>128*128*.18&&light>dark*1.35?'#192b30':'white';
    ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);return canvas;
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
const placeKey=v=>typeof geoKey==='function'?geoKey(v).replace(/\b(?:e v|gmbh)\b/g,'').replace(/\s+/g,' ').trim():C.club(v);
const teeKey=v=>globalThis.GolfbagWHS?.teeKey(v)||C.club(v);
const category=v=>/\b(damen|women|ladies|female)\b/i.test(v??'')?'women':/\b(herren|men|male)\b/i.test(v??'')?'men':'';
const sameTee=(a,b)=>teeKey(a)===teeKey(b)&&(!category(a)||!category(b)||category(a)===category(b));
function countryKey(v){
  if(!String(v??'').trim())return '';
  const raw=String(v).trim();
  if(/^[a-z]{2}$/i.test(raw))return raw.toUpperCase();
  return (typeof architectFlags==='function'?architectFlags().get(raw.toLowerCase()):null)||C.club(raw);
}
const metadataCache=new Map();
async function lookupPlace(name,country){
  const key=JSON.stringify([name,countryKey(country),document.documentElement.lang]);
  if(metadataCache.has(key))return metadataCache.get(key);
  const lang=L('de','en'),languages=lang==='de'?'de|en':'en|de';
  const endpoint=new URL('https://www.wikidata.org/w/api.php');
  const req=async params=>{
    endpoint.search=new URLSearchParams({...params,format:'json',origin:'*'});
    const r=await fetch(endpoint,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(8000)});
    if(!r.ok)throw Error('wikidata');
    return r.json();
  };
  let hits=(await req({action:'wbsearchentities',search:name,language:lang,uselang:lang,limit:'6'})).search||[];
  if(!hits.some(h=>placeKey(h.label)===placeKey(name))&&lang!=='en'){
    hits=hits.concat((await req({action:'wbsearchentities',search:name,language:'en',uselang:'en',limit:'6'})).search||[]);
  }
  const ids=[...new Set(hits.map(h=>h.id).filter(id=>/^Q\d+$/.test(id)))];
  const db=async(ids,props)=>ids.length?(await req({action:'wbgetentities',ids:ids.join('|'),props,languages,languagefallback:'1'})).entities||{}:{};
  const items=Object.values(await db(ids,'labels|aliases|descriptions|claims'));
  const claim=(x,prop)=>[...new Set((x.claims?.[prop]||[]).filter(c=>c.rank!=='deprecated').map(c=>c.mainsnak?.datavalue?.value?.id).filter(id=>/^Q\d+$/.test(id)))];
  const names=e=>[...Object.values(e.labels||{}),...Object.values(e.aliases||{}).flat()].map(v=>v.value);
  const exact=items.filter(e=>names(e).some(v=>placeKey(v)===placeKey(name))&&(
    claim(e,'P31').includes('Q1048525')||Object.values(e.descriptions||{}).some(x=>/\b(golf course|golf club|golfplatz|golfclub)\b/i.test(x.value))));
  if(!exact.length){metadataCache.set(key,null);return null;}
  const countryIds=[...new Set(exact.flatMap(e=>claim(e,'P17')))];
  const countryLabels=await db(countryIds,'labels|aliases');
  const eligible=country?exact.filter(e=>claim(e,'P17').some(id=>names(countryLabels[id]||{}).some(n=>countryKey(n)===countryKey(country)))):exact;
  if(eligible.length!==1){metadataCache.set(key,null);return null;}
  const e=eligible[0],label=x=>x?.labels?.[lang]?.value||x?.labels?.en?.value||x?.labels?.de?.value||'';
  const ci=claim(e,'P17'),arch=claim(e,'P84'),architects=await db(arch.slice(0,6),'labels');
  const result={qid:e.id,country:ci.length===1?label(countryLabels[ci[0]]):'',architect:arch.length<=6?arch.map(id=>label(architects[id])).filter(Boolean).join(', '):''};
  metadataCache.set(key,result);return result;
}

const fieldSpec=()=>[
 ['club',L('Golfplatz*','Course*'),'text'],['date',L('Spieldatum*','Playing date*'),'date'],
 ['event',L('Turniername','Tournament'),'text'],['tee',L('Abschlag','Tee'),'text'],['country',L('Land','Country'),'text'],['city',L('Ort','Town'),'text'],['architect',L('Golfplatzarchitekt','Course architect'),'text'],
 ['hcp',L('HCPI am Spieltag','Playing-day Handicap Index'),'decimal'],['cr','Course Rating','decimal'],['slope','Slope','numeric'],
 ['ph',L('Spielhandicap (PH)','Playing handicap (PH)'),'numeric'],['gbe',L('GBE gesamt laut Karte','Total adjusted gross shown'),'numeric'],
 ['roundType',L('Rundenart','Round type'),'select']
];
function open(initial=null,shareError=false,preferCourse=false,general=false){
  if(dialog.open)return;
  let picked=initial??shared,processing=false,draft=null,owner=null,checked=false,saveMode='round';
  dialog.replaceChildren();
  const heading=$el('h2',preferCourse?L('Scorekarte für einen Golfplatz einlesen','Read a scorecard for a course'):general?L('Scorekarte importieren','Import a scorecard'):L('Golf.de-Scorekarte importieren','Import a Golf.de scorecard'),{id:'dgvCardTitle'});
  const close=btn(L('Schließen','Close'));close.className='secondary';
  close.onclick=()=>{if(!processing)dialog.close();};
  dialog.oncancel=e=>{if(processing)e.preventDefault();};
  dialog.onclose=()=>{image.removeAttribute('src');raw.replaceChildren();};
  const intro=$el('p',L('Fotografiere eine Clubkarte oder teile eine einzelne Golf.de-Scorekarte. Hier kannst du eine Datei auswählen und danach den Platz, die Runde oder beides speichern. Fotos und PDFs bleiben auf deinem Gerät.','Photograph a club scorecard or share an individual Golf.de scorecard. Select a file here and then save the course, the round, or both. Photos and PDFs stay on your device.'));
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
          const rows=pdfLines(txt.items),layout=C.layoutText(rows);
          decoded=mergeHole19(C.decode(layout,ref),C.hole19Grid(rows,layout));display=layout;
          const originalView=page.getViewport({scale:1}),view=page.getViewport({scale:Math.min(3,2000/Math.max(originalView.width,originalView.height))});
          canvas=$el('canvas');canvas.width=Math.ceil(view.width);canvas.height=Math.ceil(view.height);
          await page.render({canvasContext:canvas.getContext('2d',{alpha:false}),viewport:view}).promise;
          if(!decoded.draft.holes.some(h=>h.strokes!=null)){
            const ocr=await readImage(canvas,out,ref);quality=ocr.confidence;display=ocr.layout||ocr.text||display;
            const fromImage=C.decode(display,ref),plain=C.decode(ocr.text,ref);
            if(!fromImage.draft.hole19&&plain.draft.hole19)Object.assign(fromImage.draft,{hole19:plain.draft.hole19,club:plain.draft.club,tee:plain.draft.tee});
            if(ocr.grid||fromImage.draft.holes.length||!decoded.draft.holes.length)decoded=mergeHole19(fromImage,ocr.grid);
          }
        }finally{await task.destroy();}
      }else{
        canvas=await prepareImage(picked);const r=await readImage(canvas,out,ref);quality=r.confidence;
        const laid=C.decode(r.layout,ref),plain=C.decode(r.text,ref);
        // The coordinate-based parse is preferred. Do not fall back to rows that would shift after a gap.
        decoded=laid.draft.holes.length||laid.ambiguous?laid:plain;display=r.layout||r.text;
        const header=laid.draft.hole19||plain.draft.hole19;
        if(header&&!decoded.draft.hole19)Object.assign(decoded.draft,{hole19:header,club:header.club,tee:header.tee});
        decoded=mergeHole19(decoded,r.grid);
      }
      if(data.profile?.id!==expected)throw Error('profile');
      renderOriginal(canvas,display);
      const d=decoded.draft,recognized=d.holes.filter(h=>h.strokes!=null).length;
      start(d,expected);
      if(recognized&&!decoded.ambiguous)status(out,recognized+' Lochscores vorgeschlagen. '+(quality!=null&&quality<70?'Die Texterkennung war unsicher. ':'')+'Bitte mit dem Original vergleichen.',recognized+' hole scores suggested. '+(quality!=null&&quality<70?'Recognition confidence was low. ':'')+'Compare with the original before saving.');
      else if(d.holes.some(h=>h.par!=null)&&!decoded.ambiguous)status(out,'Bahndaten vorgeschlagen. Ohne tatsächliche Schläge kannst du nur den Platz speichern.','Hole data suggested. Without actual strokes you can save the course only.');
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
  function matchFields(){
    if(draft.hole19||draft.hole19Checks)return false; // A round overview is not a source for historical ratings or scores.
    const fields=C.candidate(draft,C.historyFor(data,owner));if(!fields||!Object.keys(fields).length)return false;
    for(const [k,v] of Object.entries(fields)){
      // Numeric plus-Handicap from an archive is stored as negative; show it as entered.
      draft[k]=k==='hcp'&&typeof v==='number'&&v<0?'+'+Math.abs(v):v;
    }
    return true;
  }
  function start(d,profile){
    draft=d;owner=profile;checked=false;saveMode=preferCourse||(!d.holes.some(h=>h.strokes!=null)&&d.holes.some(h=>h.par!=null))?'course':'round';
    const numbers=d.holes.map(h=>h.no);
    let layout=numbers.length&&numbers.every(n=>n>=10)?'back':numbers.length&&numbers.every(n=>n<=9)?'front':'18';
    // A partial crop never asserts a 9-hole round. User must choose the actual layout.
    if(numbers.length<9||d.hole19?.count===18)layout='18';
    const reshape=side=>{
      const old=new Map(draft.holes.map(h=>[h.no,h])),offset=side==='back'?9:0,n=side==='18'?18:9;
      draft.holes=Array.from({length:n},(_,i)=>old.get(i+offset+1)||C.newHole(i+offset+1));
    };
    reshape(layout);
    const filled=matchFields();
    const sources=[...(data.courses||[]).filter(c=>!c.personalHidden).map(c=>({c})),
      ...(typeof ownRounds==='function'?ownRounds():[]).filter(r=>r.c?.tee&&!r.c.personalHidden).map(r=>({c:r.c,archived:true}))];
    const records=sources.map(({c})=>({c}));
    const roster=golfPlayedRoster(records.map(r=>({r,skipRound:true})),[]);
    const localGroups=new Map();
    for(const [i,{c,archived}] of sources.entries()){
      if(!c?.name)continue;
      const place=roster.courseByRound.get(records[i]);
      const key=place?.key??JSON.stringify([placeKey(c.name),countryKey(c.country)]);
      if(!localGroups.has(key))localGroups.set(key,{key,name:place?.name||c.name,country:place?.country||c.country,
        city:place?.location||c.location||c.city,aliases:[...(place?.managementNames||[]),c.name],tees:new Map()});
      const g=localGroups.get(key);
      if(!c.tee)continue;
      const signature=JSON.stringify([teeKey(c.tee),category(c.tee),c.cr,c.slope,c.pars,c.idx]);
      if(!g.tees.has(signature))g.tees.set(signature,{c,archived});
    }
    const choices=[...localGroups.values()].sort((a,b)=>a.name.localeCompare(b.name,L('de','en')));
    let chosenClub='',chosenTee='',appliedClub='',appliedTee='',confirmation='';
    const draw=(matched=filled,keepLocal=false)=>{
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
        e.dataset.field=k;e.value=v;wrap.append(e);e.oninput=()=>{draft[k]=e.value.trim();if(['club','country','architect'].includes(k))delete draft.placeQid;if(k==='club'||k==='country'){chosenClub='';chosenTee='';}refresh(true);};return wrap;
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
      const localBox=$el('section','',{class:'dgv-course-lookup','aria-labelledby':'dgv-local-course-title'});
      const localHeader=$el('h4',L('Golfplatzsuche im eigenen Bestand','Find a course in your collection'),{id:'dgv-local-course-title'});
      const clubSelect=$el('select','',{id:'dgvLocalClub'});
      const clubLabel=$el('label',L('Vorhandener Golfclub','Saved golf club'),{for:'dgvLocalClub'});clubLabel.append(clubSelect);
      const localSelect=$el('select','',{id:'dgvLocalTee'});
      const teeLabel=$el('label',L('Gespielter Abschlag / Farbe','Played tee / colour'),{for:'dgvLocalTee'});teeLabel.append(localSelect);
      const applyLocal=btn(L('Club und Abschlag übernehmen','Use club and tee'));applyLocal.id='dgvApplyLocalTee';
      const look=btn(L('Land und Architekt nachschlagen','Look up country and architect'));
      const lookupStatus=$el('p','',{role:'status',class:'dgv-meta-status'});
      const hint=$el('p','',{class:'dgv-local-hint'});
      const cite=$el('p');
      look.className='secondary';
      const meta=$el('details');meta.open=keepLocal;meta.append($el('summary',L('Weitere Platzangaben','More course details')),look,lookupStatus,cite,
        $el('small',L('Zuerst wird lokal gesucht. Falls nötig, geht nur der öffentliche Golfplatzname an Wikidata, nie dein Foto oder Ergebnis.','Searches locally first. If needed, only the public course name goes to Wikidata, never your photo or result.')));
      const identityFields=$el('div','',{class:'dgv-inputs'});
      identityFields.append(clubLabel,teeLabel);
      const localState=$el('p',confirmation,{role:'status',class:'dgv-local-status'});
      localBox.append(localHeader,hint,identityFields,applyLocal,localState,meta);
      editor.insertBefore(localBox,head);
      const setOptions=(select,placeholder,options,value)=>{
        const sig=JSON.stringify([placeholder,options]);
        if(select.dataset.options!==sig){
          select.dataset.options=sig;
          select.replaceChildren($el('option',placeholder,{value:''}));
          for(const [id,text] of options)select.append($el('option',text,{value:id}));
        }
        select.value=value;
      };
      let clubs=[],savedTees=[];
      const paintLocal=()=>{
        clubs=C.courseSuggestions(draft.club,choices,placeKey).filter(c=>!draft.country||!c.country||countryKey(c.country)===countryKey(draft.country));
        if(!clubs.some(c=>c.key===chosenClub))chosenClub='';
        const group=clubs.find(c=>c.key===chosenClub)|| (draft.club&&clubs.length===1?clubs[0]:null);
        setOptions(clubSelect,L('Golfclub wählen','Choose a golf club'),clubs.map(c=>[c.key,[c.name,c.city,c.country].filter(Boolean).join(' · ')]),group?.key||'');
        savedTees=group?[...group.tees].sort(([,a],[,b])=>Number(!draft.tee||!sameTee(a.c.tee,draft.tee))-Number(!draft.tee||!sameTee(b.c.tee,draft.tee))||a.c.tee.localeCompare(b.c.tee,L('de','en'))):[];
        if(!savedTees.some(([id])=>id===chosenTee))chosenTee='';
        setOptions(localSelect,L('Abschlag bestätigen','Confirm tee'),savedTees.map(([id,{c,archived}])=>[id,
          [draft.tee&&sameTee(c.tee,draft.tee)?'★ '+c.tee:c.tee,c.cr!=null?'CR '+c.cr:'',c.slope!=null?'Slope '+c.slope:'',archived?L('Archiv','Archive'):''].filter(Boolean).join(' · ')
        ]),chosenTee);
        localSelect.disabled=!savedTees.length;
        applyLocal.disabled=!group||Boolean(savedTees.length&&!chosenTee);
        applyLocal.textContent=savedTees.length?L('Club und Abschlag übernehmen','Use club and tee'):L('Golfclub übernehmen','Use golf club');
        const recognized=draft.hole19?.tee;
        hint.textContent=(recognized?L('Auf dem Bild: '+recognized+'. ','On the image: '+recognized+'. '):'')+
          (!clubs.length?L('Kein lokaler Treffer. Du kannst den Platznamen unten ändern oder manuell fortfahren.','No local match. Change the course name below or continue manually.'):
           L('Wähle den gespielten Abschlag. ★ markiert passende Namen oder Farben.','Choose the tee you played. ★ marks matching names or colours.'));
        cite.replaceChildren();
        if(draft.placeQid)cite.append($el('a',L('Vorschlag aus Wikidata prüfen','Verify suggestion on Wikidata'),{href:'https://www.wikidata.org/wiki/'+draft.placeQid,target:'_blank',rel:'noopener noreferrer'}));
      };
      clubSelect.onchange=()=>{chosenClub=clubSelect.value;chosenTee='';confirmation=localState.textContent='';refresh(true);};
      localSelect.onchange=()=>{chosenTee=localSelect.value;confirmation=localState.textContent='';refresh(true);};
      applyLocal.onclick=()=>{
        const group=clubs.find(c=>c.key===clubSelect.value);
        const selected=savedTees.find(([id])=>id===chosenTee)?.[1];
        if(!group||(!selected&&savedTees.length))return;
        let next={...draft,club:group.name};
        if(!next.country&&group.country)next.country=group.country;
        if(!next.city&&group.city)next.city=group.city;
        if(selected){
          const c=selected.c;
          const ratedHoles=Number(c.holeCount)||(c.pars?.length===9?9:18);
          const canRate=draft.holes.length===ratedHoles&&(!draft.hole19||draft.hole19.count===ratedHoles)&&
            (ratedHoles!==9||draft.holes[0]?.no===1);
          const sourcePar=draft.hole19?.par;
          const parMismatch=sourcePar&&draft.hole19.count===ratedHoles&&c.pars?.length===ratedHoles&&c.pars.every(p=>Number.isInteger(p)&&p>=3&&p<=6)&&c.pars.reduce((sum,p)=>sum+p,0)!==sourcePar;
          const conflicts=parMismatch||draft.holes.some(h=>h.par&&c.pars?.[h.no-1]!=null&&Number(h.par)!==Number(c.pars[h.no-1])||
            h.si&&c.idx?.[h.no-1]!=null&&Number(h.si)!==Number(c.idx[h.no-1]))||
            (canRate&&[['cr',c.cr],['slope',c.slope]].some(([k,v])=>draft[k]&&v!=null&&Number(String(draft[k]).replace(',','.'))!==Number(v)));
          if(conflicts){status(localState,'Dieser Abschlag weicht bei Par, SI, CR oder Slope von der Vorschau ab. Nichts ergänzt.','This tee conflicts with the preview’s par, SI, CR or slope. Nothing was filled in.');return;}
          if(draft.hole19?.tee&&!sameTee(c.tee,draft.hole19.tee)&&!confirm(L('Auf dem Bild steht '+draft.hole19.tee+'. Trotzdem '+c.tee+' übernehmen?','The image shows '+draft.hole19.tee+'. Use '+c.tee+' anyway?')))return;
          if(appliedClub&&(appliedClub!==group.key||appliedTee!==chosenTee)){
            status(localState,'Es wurden bereits Platzdaten übernommen. Lies die Karte neu ein, wenn du einen anderen gespeicherten Abschlag übernehmen möchtest.','Course data has already been filled in. Read the card again to use a different saved tee.');return;
          }
          next=C.applyTee({...next,tee:c.tee},canRate?c:{...c,cr:null,slope:null});
          confirmation=canRate?L('Club und Abschlag übernommen. Fehlende Platzdaten wurden ergänzt.','Club and tee applied. Missing course details were filled.'):
            L('Club und Abschlag übernommen. CR und Slope passen nicht zur gewählten Lochzahl und wurden nicht ergänzt.','Club and tee applied. CR and slope do not match the hole count and were not filled.');
          appliedClub=group.key;appliedTee=chosenTee;
        }else confirmation=L('Golfclub übernommen. Abschlagsdaten bitte manuell ergänzen.','Club applied. Enter the tee details manually.');
        delete next.placeQid;
        draft=next;checked=false;draw(matched);
      };
      look.onclick=async()=>{
        if(!draft.club){status(lookupStatus,'Bitte erst den öffentlichen Platznamen eingeben.','Enter the public course name first.');return;}
        const key=placeKey(draft.club),name=draft.club,start=draft;
        const history=typeof lifeRows==='function'?lifeRows().map(x=>({name:x.club,country:x.country,architect:x.architect,location:x.city})):[];
        const matching=C.matchingCourses(draft,[...(data.courses||[]),...(data.archive||[]).map(r=>r.c).filter(Boolean),...history],placeKey)
          .filter(c=>!draft.country||!countryKey(c.country)||countryKey(c.country)===countryKey(draft.country));
        const countries=new Set(matching.map(c=>countryKey(c.country)).filter(Boolean));
        let filled=false;
        if(countries.size<=1){
          for(const [field,selector] of [['country',c=>c.country],['city',c=>c.location||c.city],['architect',c=>c.architect]]){
            const found=new Map(matching.map(selector).filter(v=>v&&!/^(unbekannt|unknown|[-–])$/i.test(v.trim())).map(v=>[field==='country'?countryKey(v):C.club(v),v]));
            if(!draft[field]&&found.size===1){draft[field]=found.values().next().value;filled=true;}
          }
        }
        if((draft.country&&draft.architect)||!navigator.onLine){
          checked=false;draw(matched,true);
          editor.querySelector('.dgv-meta-status').textContent=filled?L('Eindeutige lokale Angaben ergänzt. Bitte prüfen.','Filled unambiguous local details. Please review.'):L('Keine weiteren eindeutigen lokalen Angaben gefunden.','No further unambiguous local details found.');
          return;
        }
        look.disabled=true;
        status(lookupStatus,'Öffentlichen Platznamen in Wikidata suchen …','Searching the public course name on Wikidata …');
        try{
          const result=await lookupPlace(name,draft.country);
          if(start!==draft||key!==placeKey(draft.club)||!editor.contains(look))return;
          if(result){
            for(const field of ['country','architect'])if(!draft[field]&&result[field]){draft[field]=result[field];filled=true;draft.placeQid=result.qid;}
          }
          checked=false;draw(matched,true);
          editor.querySelector('.dgv-meta-status').textContent=filled?L('Vorgeschlagene Angaben bitte prüfen.','Review the suggested details.'):
            L('Keine eindeutigen zusätzlichen Angaben. Land und Architekt bleiben optional.','No unambiguous additional details. Country and architect are optional.');
        }catch{
          if(start===draft&&key===placeKey(draft.club)&&editor.contains(look)){checked=false;draw(matched,true);editor.querySelector('.dgv-meta-status').textContent=L('Online-Suche nicht verfügbar. Du kannst die Angaben manuell ergänzen.','Online lookup is unavailable. You can enter the details manually.');}
        }finally{look.disabled=false;}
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
      const originalTotals=$el('section','',{class:'dgv-hole19-check',id:'dgvHole19Check','aria-live':'polite'});
      const expected=draft.hole19Checks||(draft.hole19?.gross!=null?{total:draft.hole19.gross}:null);
      const checkOutput=$el('p','',{id:'dgvHole19Totals'});
      const checkWarning=$el('p','',{id:'dgvHole19Warning',role:'status'});
      if(expected){
        draft.hole19Checks=expected;
        originalTotals.append($el('h4',L('Hole19: Summenkontrolle','Hole19: score totals check')),checkOutput,checkWarning);
        const fields=$el('details');fields.append($el('summary',L('Summen laut Original prüfen oder ergänzen','Review or enter the totals from the original')));
        const controls=$el('div','',{class:'dgv-inputs'});
        for(const [key,label] of [['front',L('Bahnen 1–9','Front nine')],['back',L('Bahnen 10–18','Back nine')],['total',L('Gesamtschläge','Total strokes')],['net',L('Nettopunkte','Net points')]]){
          const labelEl=$el('label',label),input=$el('input','',{type:'text',inputmode:'numeric',maxlength:'3','data-original-total':key});
          input.value=expected[key]??'';input.oninput=()=>{expected[key]=input.value.trim();refresh(true);};
          labelEl.append(input);controls.append(labelEl);
        }
        fields.append(controls);originalTotals.append(fields);editor.append(originalTotals);
      }
      const totals=$el('p','',{id:'dgvPhotoTotals',class:'dgv-notice'}),mode=$el('select','',{id:'dgvSaveMode'});
      const modeLabel=$el('label',L('Was möchtest du speichern?','What would you like to save?'));
      for(const [k,l] of [['round',L('Nur die gespielte Runde','Played round only')],['course',L('Nur den Platz / Abschlag','Course / tee only')],['both',L('Platz und gespielte Runde','Course and played round')]])mode.append($el('option',l,{value:k}));
      mode.value=saveMode;modeLabel.append(mode);
      const warn=$el('p','',{role:'status',id:'dgvCardPlan'}),confirmLabel=$el('label','',{class:'dgv-check'});
      const tick=$el('input','',{type:'checkbox',id:'dgvCardReviewed'}),checkText=$el('span');tick.checked=checked;confirmLabel.append(tick,checkText);
      const save=btn(L('Geprüfte Scorekarte speichern','Save reviewed scorecard'));save.id='dgvCardSave';
      editor.append(totals,modeLabel,warn,confirmLabel,save);
      const codeText=code=>({
        required:L('Golfplatz und Spieldatum fehlen oder sind ungültig.','Course or playing date is missing or invalid.'),
        layout:L('Bitte die richtigen gespielten Bahnen auswählen.','Select the correct holes played.'),
        scores:L('Mindestens ein tatsächlicher Lochscore oder ein ausdrückliches X fehlt.','Enter at least one actual hole score or an explicit X.'),
        indices:L('Die Bahn-Vorgaben (SI) enthalten doppelte Werte.','The stroke indices contain duplicates.'),
        number:L('Mindestens ein Wert liegt außerhalb des gültigen Bereichs.','At least one value is outside its valid range.'),
        profile:L('Bitte zuerst ein eigenes Profil anlegen und den Import neu öffnen.','Set up your own profile, then reopen the import.'),
        conflict:L('Ähnliche Runde mit abweichenden Daten oder mehrere Treffer. Nichts wird überschrieben. Prüfe Datum, Platz und Lochwerte.','A similar round differs, or there are multiple matches. Nothing will be overwritten. Check date, course and hole results.'),
        duplicate:L('Die Scorekarte ist bereits vorhanden. Es werden keine Rundendaten geändert.','The scorecard is already in the archive. No round data will be changed.'),
        add:L('Eine neue Scorekarte wird zum Archiv hinzugefügt. Fehlende Werte bleiben leer.','One new scorecard will be added. Missing values stay blank.'),
        courseRequired:L('Für den Platz bitte Name und Abschlag eintragen.','Enter the course and tee names.'),
        courseLayout:L('Für einen neuen spielbaren Abschlag benötigt Golfbag derzeit die vollen 18 Bahnen. Eine 9-Loch-Runde kannst du separat im Archiv speichern.','To add a new playable tee, Golfbag currently needs all 18 holes. You can still save a nine-hole round to the archive.'),
        courseIncomplete:L('Für den Platz fehlen gültiges Course Rating, Slope oder Par und eindeutiger SI für alle 18 Bahnen.','The course needs valid Course Rating, Slope, par and a unique SI for all 18 holes.'),
        courseAmbiguous:L('Mehrere Plätze mit diesem Namen. Bitte das Land angeben.','Several courses share this name. Enter the country.'),
        courseConflict:L('Dieser Abschlag ist schon mit anderen Werten gespeichert. Er wird nicht überschrieben. Prüfe die Angaben oder gib dem anderen Abschlag einen eindeutigen Namen.','This tee is already saved with different ratings or hole data. It will not be overwritten. Check the details or give the other tee a distinct name.'),
        courseExists:L('Dieser Platz und Abschlag sind schon gespeichert. Kein Duplikat.','This course and tee are already saved. No duplicate.'),
        courseAdd:L('Platz und Abschlag werden für „Ab aufs Grün“ gespeichert.','The course and tee will be available under “Play golf”.')
      }[code]);
      function refresh(reset=false){
        if(reset){checked=false;tick.checked=false;}
        paintLocal();
        const wantRound=saveMode!=='course',wantCourse=saveMode!=='round';
        const round=wantRound?C.plan(draft,data,owner):null,course=wantCourse?C.coursePlan(draft,data.courses||[],placeKey,sameTee,countryKey):null;
        const rmod=round&&['add','merge'].includes(round.code),cmod=course?.code==='courseAdd';
        const ok=(!wantRound||rmod||round.code==='duplicate')&&(!wantCourse||cmod||course.code==='courseExists')&&(rmod||cmod);
        const missing=['tee','cr','slope','hcp'].some(k=>draft[k]===''||draft[k]==null)||draft.holes.some(h=>!h.par||!h.si||!h.strokes);
        const notes=[course?codeText(course.code):'',round?(round.code==='merge'?L(round.count+' fehlende Lochscores werden ergänzt; alle anderen Rundendaten bleiben unverändert.',round.count+' missing hole scores will be filled; all other round data stays unchanged.'):codeText(round.code)):''];
        if(rmod&&missing)notes.push(L('Ohne vollständige Angaben ist eine Handicap-Auswertung möglicherweise nicht möglich.','Missing details may prevent a handicap calculation.'));
        warn.textContent=notes.filter(Boolean).join(' ');
        checkText.textContent=wantRound?L('Ich habe die Werte geprüft und die Karte gehört zu meinem Profil.','I reviewed the values and this scorecard belongs to my profile.'):
          L('Ich habe die Platz- und Abschlagsdaten geprüft.','I reviewed the course and tee details.');
        if(expected){
          const labels={front:L('Vorne','Front'),back:L('Hinten','Back'),total:L('Gesamt','Total')};
          const checks=C.hole19Review(draft);
          checkOutput.textContent=checks.map(x=>labels[x.key]+': '+(x.complete?x.sum:L('unvollständig','incomplete'))+
            (x.expected!=null?' / '+x.expected+' '+L('laut Original','on original'):'')).join(' · ')+
            (C.num(expected.net,0,999,true)!=null?' · '+expected.net+' '+L('Nettopunkte laut Original','net points on original'):'');
          const mismatches=checks.filter(x=>x.mismatch).map(x=>labels[x.key]);
          const partial=checks.some(x=>!x.complete&&x.expected!=null);
          const disagree=C.num(expected.front,1,999,true)!=null&&C.num(expected.back,1,999,true)!=null&&C.num(expected.total,1,999,true)!=null&&+expected.front + +expected.back!==+expected.total;
          checkWarning.textContent=mismatches.length||disagree?L('Summen weichen ab. Bitte Lochwerte und Original vor dem Speichern prüfen.','Totals do not match. Check the hole scores and original before saving.'):
            partial?L('Nicht alle Lochschläge lesbar. Es wurden keine Lücken aus der Summe ergänzt.','Some hole scores are missing. Totals were not used to fill in gaps.'):'';
          checkWarning.hidden=!checkWarning.textContent;
        }
        const a=C.achievements(draft);
        totals.hidden=!a.played||!wantRound;
        totals.textContent=(a.complete?L('Schläge gesamt: ','Total strokes: ')+a.strokes:L('Bahnen mit tatsächlichen Schlägen: ','Holes with actual strokes: ')+a.played+'/'+draft.holes.length)+
          ' · '+a.pars+' Pars · '+a.birdies+' Birdies · '+a.eagles+' Eagles · '+a.albatrosses+L(' Albatrosse',' albatrosses')+' · '+a.hio+' Hole-in-Ones';
        save.disabled=!ok||!checked;
        return {round,course,rmod,cmod,ok};
      }
      mode.onchange=()=>{saveMode=mode.value;refresh(true);};
      tick.onchange=()=>{checked=tick.checked;refresh();};
      save.onclick=()=>{
        const p=refresh();if(!checked||!p.ok)return;
        const current=localStorage.getItem('golfExperience1');let stored;
        if(current){
          try{
            stored=JSON.parse(current);
            if(JSON.stringify(stored.archive||[])!==JSON.stringify(data.archive||[])||JSON.stringify(stored.courses||[])!==JSON.stringify(data.courses||[])||
              (p.rmod&&stored.profile?.id!==owner)){
              status(out,'Archiv, Plätze oder Profil wurden geändert. App neu öffnen und erneut prüfen.','Archive, courses or profile changed. Reopen the app and review again.');return;}
          }catch{status(out,'Datensicherung konnte nicht gelesen werden. Nichts gespeichert.','Could not verify stored data. Nothing saved.');return;}
        }
        const next={...data,...stored,archive:p.rmod?(p.round.code==='add'?[p.round.row,...data.archive]:data.archive.map(r=>r===p.round.target?p.round.row:r)):data.archive,
          courses:p.cmod?[...data.courses,p.course.course]:data.courses};
        try{
          localStorage.setItem('golfExperience1',JSON.stringify(next));data=next;
        }catch{status(out,'Kein Speicherplatz vorhanden. Nichts geändert.','Not enough storage. Nothing was changed.');return;}
        if(p.cmod)try{options();refreshRoundSetup();}catch{}
        if(typeof golfBackupUI==='function')try{golfBackupUI();}catch{}
        draft=null;editor.replaceChildren();shared=null;picked=null;file.value='';source.textContent='';original.hidden=true;image.removeAttribute('src');raw.replaceChildren();
        out.textContent=[p.cmod?L('Platz und Abschlag gespeichert.','Course and tee saved.'):'',
          p.rmod?(p.round.code==='add'?L('Scorekarte gespeichert.','Scorecard saved.'):L('Fehlende Einzelschläge ergänzt.','Missing hole scores filled.')):''].filter(Boolean).join(' ');
      };
      refresh();
    };
    draw();
  }
  if(shareError)status(out,'Keine gültige Datei empfangen. Wähle eine PNG-, JPEG- oder PDF-Datei aus.','No supported file received. Choose a PNG, JPEG or PDF.');
  else if(picked)status(out,'Datei empfangen. Du kannst sie jetzt erkennen lassen oder manuell eingeben.','File received. You can recognize it now or enter it manually.');
  dialog.append($el('div','',{class:'dgv-dialog-top'}),intro,label,source,pageLabel,pack,inspect,manual,out,original,editor);
  dialog.firstChild.append(heading,close);dialog.showModal();
}
(async()=>{
  const url=new URL(location.href),id=url.searchParams.get('dgv-file');
  if(!id||globalThis.GolfDemo?.active)return;
  url.searchParams.delete('dgv-file');history.replaceState(history.state,'',url);
  try{shared=await getShared(id);}catch{}
  open(shared,!shared,false,true);
})();
})();
