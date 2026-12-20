(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GolfBirdiebook = api;
})(globalThis, function () {
  'use strict';
  const fields = { notes:['Notizen','Notes'], clubs:['Bevorzugte Schläger','Preferred clubs'], strategy:['Spielstrategie','Game plan'], hazards:['Gefahrenstellen','Hazards'], landing:['Bevorzugte Landepunkte','Preferred landing spots'] };
  const clean = s => typeof s === 'string' ? s.trim() : '';
  const normalize = s => clean(s).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  const maxPhoto = 72000, maxPhotos = 2, maxTotalPhotos = 650 * 1024;
  const photoPattern = /^data:image\/jpeg;base64,[a-z0-9+/]+={0,2}$/i;
  const maxText = 1600;
  const settings = (c, r, W) => {
    if (!c || !clean(c.name)) return null;
    const part = r && W?.parts(r);
    const size = part?.n ?? ([9,18].includes(Number(c.holeCount)) ? Number(c.holeCount) : c.pars?.length);
    if (![9,18].includes(size)) return null;
    const offset = part?.offset ?? 0;
    const numbers = Array.from({length:size}, (_,i) => i + 1 + offset);
    const pars = numbers.map((n,i) => {
      const value = Number(c.pars?.[c.pars?.length === size ? i : n - 1]);
      return Number.isInteger(value) && value >= 3 && value <= 6 ? value : null;
    });
    const label = [c.layoutName, c.layout, c.courseName].map(clean).find(v => v && normalize(v) !== normalize(c.name)) || '';
    const foreignId = r?.dgvRound?.dgvCourseCode ?? c.dgvCourseCode;
    const explicit = label ? normalize(label) : foreignId ? 'dgv:' + foreignId : '';
    return {numbers,pars,explicit,label,part};
  };
  function identity(c, placeKey) {
    return clean(placeKey?.(c)) || JSON.stringify([normalize(c.name),normalize(c.country),normalize(c.location)]);
  }
  function collect(courses, rounds, {placeKey, whs:W}) {
    const catalog = new Map();
    const add = (c,r) => {
      const s = settings(c,r,W);
      if (!s) return;
      const place = identity(c,placeKey), shape = JSON.stringify(s.pars);
      const base = JSON.stringify([place,s.numbers,shape]);
      // Named layouts with equal pars remain separate. A single clearly
      // matching unnamed round is assigned later, never an ambiguous one.
      const key = JSON.stringify([base,s.explicit]);
      if (!catalog.has(key)) catalog.set(key,{
        key,base,place,name:clean(c.name),country:clean(c.country),location:clean(c.location),
        label:s.label,explicit:s.explicit,numbers:s.numbers,pars:s.pars,metrics:[],records:[],course:c
      });
      if (r && s.part) catalog.get(key).records.push({round:r,scores:s.part.scores});
    };
    for (const c of courses || []) add(c);
    for (const r of rounds || []) add(r.c,r);
    const bases = new Map();
    for (const d of catalog.values()) {
      if (!bases.has(d.base)) bases.set(d.base,[]);
      bases.get(d.base).push(d);
    }
    for (const layouts of bases.values()) {
      const known = layouts.filter(d => d.explicit);
      const unknown = layouts.find(d => !d.explicit);
      if (known.length === 1 && unknown && unknown.pars.every(p => p !== null)) {
        known[0].records.push(...unknown.records);
        catalog.delete(unknown.key);
      }
    }
    for (const d of catalog.values()) {
      const ordered = [...d.records].sort((a,b)=>(W.date(b.round.date)||'').localeCompare(W.date(a.round.date)||''));
      d.metrics = d.numbers.map((_,i)=>{
        const records = ordered.filter(x=>Number.isInteger(x.scores[i]) && x.scores[i] > 0);
        const best = records.reduce((a,b)=>a && a.scores[i]<=b.scores[i]?a:b,null);
        return {
          best:best?.scores[i]??null,bestRound:best?.round??null,
          avg:records.length?records.reduce((sum,x)=>sum+x.scores[i],0)/records.length:null,
          recent:records.slice(0,4).map(x=>x.round)
        };
      });
    }
    return [...catalog.values()];
  }
  function validateEntries(value) {
    if (!Array.isArray(value) || value.length > 4000) throw new TypeError('birdiebook entries');
    const seen = new Set(); let bytes = 0;
    return value.map(e => {
      if (!e || typeof e !== 'object' || !clean(e.key) || e.key.length > 1200 ||
          !clean(e.name) || e.name.length > 300 || !Number.isInteger(e.hole) || e.hole < 1 || e.hole > 18 ||
          !Array.isArray(e.numbers) || ![9,18].includes(e.numbers.length) || !e.numbers.includes(e.hole) ||
          ![1,10].includes(e.numbers[0]) || e.numbers.some((n,i)=>n!==e.numbers[0]+i || n>18) ||
          !Array.isArray(e.photos) || e.photos.length > maxPhotos) throw new TypeError('birdiebook invalid');
      const id=JSON.stringify([e.key,e.hole]);
      if (seen.has(id)) throw new TypeError('birdiebook duplicate');
      seen.add(id);
      const out={key:e.key,hole:e.hole,name:e.name,numbers:[...e.numbers],photos:[]};
      for (const k of ['label','country','location',...Object.keys(fields)]) {
        if (typeof e[k] !== 'string' || e[k].length > maxText) throw new TypeError('birdiebook text');
        out[k]=e[k];
      }
      for (const img of e.photos) {
        if (typeof img !== 'string' || img.length > maxPhoto || !photoPattern.test(img)) throw new TypeError('birdiebook photo');
        bytes += img.length;
        if (bytes > maxTotalPhotos) throw new TypeError('birdiebook photo limit');
        out.photos.push(img);
      }
      return out;
    });
  }
  async function compress(file) {
    if (!file || !/^image\//.test(file.type) || file.size > 15 * 1024 * 1024) throw new TypeError('invalid image');
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      await new Promise((accept,reject)=>{
        image.onload=accept; image.onerror=reject; image.src=url;
      });
      const {naturalWidth:w,naturalHeight:h} = image;
      if (!w || !h) throw new TypeError('invalid dimensions');
      const canvas = document.createElement('canvas');
      for (const size of [850,680,510,360,260]) {
        const factor = Math.min(size/Math.max(w,h),1);
        canvas.width = Math.max(1,Math.round(w*factor));
        canvas.height = Math.max(1,Math.round(h*factor));
        const ctx = canvas.getContext('2d',{alpha:false});
        if (!ctx) throw new Error('image unavailable');
        ctx.fillStyle = '#fff'; ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(image,0,0,canvas.width,canvas.height);
        const img = canvas.toDataURL('image/jpeg',.72);
        if (img.length <= maxPhoto && photoPattern.test(img)) return img;
      }
      throw new Error('image unavailable');
    } finally { URL.revokeObjectURL(url); }
  }
  function mount(host, opts) {
    const en = (opts.language?.() || document.documentElement.lang) === 'en';
    const t = (de,english) => en ? english : de;
    const courses=opts.getCourses?.() || [];
    const layouts = collect(courses, opts.getRounds?.() || [],{placeKey:opts.placeKey,whs:opts.whs || globalThis.GolfbagWHS});
    for(const c of courses){
      if(!clean(c?.name)||settings(c)) continue;
      const place=identity(c,opts.placeKey);
      if(layouts.some(d=>d.place===place && !d.userLayout)) continue;
      for(const holeCount of [9,18]) {
        const numbers=Array.from({length:holeCount},(_,i)=>i+1), key=JSON.stringify([place,'personal-layout',holeCount]);
        if(!layouts.some(d=>d.key===key))layouts.push({key,place,course:c,name:clean(c.name),country:clean(c.country),
          location:clean(c.location),label:t('Eigenes Layout','Personal layout'),numbers,metrics:[],pars:[],userLayout:true});
      }
    }
    const read = () => opts.getEntries?.() || [];
    for (const e of read()) {
      if (!layouts.some(x=>x.key===e.key)) layouts.push({...e,archived:true,metrics:[],pars:[]});
    }
    const el = (tag,text,cls) => {
      const x = document.createElement(tag);
      if (text) x.textContent=text;
      if (cls) x.className=cls;
      return x;
    };
    const btn=(label,fn)=>{const b=el('button',label,'secondary');b.type='button';b.onclick=fn;return b;};
    const wrap = el('div','','golf-birdiebook');
    const search = el('input'); search.type='search';
    search.placeholder=t('Golfplatz, Ort oder Land','Course, city or country');
    const label = el('label',t('Golfplatz suchen','Find a golf course'));label.append(search);
    const suggestions=el('div','','bb-suggestions'), content=el('section');
    wrap.append(label,suggestions,content);
    host.replaceChildren(wrap);
    let active=null, hole=null, dirty=false, busy=false;
    const guard=()=>!busy&&(!dirty || confirm(t('Nicht gespeicherte Änderungen verwerfen?','Discard unsaved changes?')));
    const formatter=new Intl.NumberFormat(en?'en':'de',{maximumFractionDigits:1});
    const caption = d => [d.name,d.label,d.numbers.length===9 && d.numbers[0]===10?t('Bahnen 10–18','Holes 10–18'):d.numbers.length+t(' Loch',' holes'),d.country,d.archived?t('Gespeichertes Birdiebook','Saved birdie book'):''].filter(Boolean).join(' · ');
    function list() {
      const q=normalize(search.value).split(/\s+/).filter(Boolean);
      const query=search.value;
      const matches=globalThis.GolfPersonal?.search?.(query,layouts) || layouts.filter(d=>q.every(w=>normalize([d.name,d.label,d.location,d.country].filter(Boolean).join(' ')).includes(w)));
      const results=[...new Set([...matches,...layouts.filter(d=>d.label&&q.length&&q.every(w=>normalize([d.label,d.name,d.country,d.location].join(' ')).includes(w)))])]
        .sort((a,b)=>a.name.localeCompare(b.name,en?'en':'de')||a.key.localeCompare(b.key));
      suggestions.replaceChildren();
      if (!results.length) suggestions.append(el('p',t('Keine passenden Plätze gefunden.','No matching courses.')));
      for (const d of results.slice(0,8)) {
        const b=btn(caption(d),()=>{
          if (!guard()) return;
          active=d; hole=d.numbers[0]; dirty=false;
          search.value=d.name; suggestions.hidden=true; render();
          content.querySelector('h3').focus();
        });
        suggestions.append(b);
      }
      if(results.length>8)suggestions.append(el('small',t('Tippe weiter, um die Treffer einzugrenzen.','Keep typing to narrow the results.')));
    }
    search.oninput=()=>{suggestions.hidden=false;list();};
    search.onfocus=()=>{suggestions.hidden=false;list();};
    list();
    if(layouts.length===0) return;
    content.append(el('p',t('Wähle einen Platz, um deine Bahnnotizen und Platzhistorie zu sehen.','Select a course to see your hole notes and course history.')));
    function render() {
      const d=active,index=d.numbers.indexOf(hole);
      const previous=read().find(x=>x.key===d.key&&x.hole===hole);
      let photos=[...(previous?.photos||[])], fieldsUi={};
      const head=el('h3',caption(d));head.tabIndex=-1;
      const choice=el('select');
      for(const n of d.numbers) {
        const option=el('option',t('Bahn ','Hole ')+n);option.value=n;choice.append(option);
      }
      choice.value=hole;
      choice.onchange=()=>{
        if (!guard()) {choice.value=hole;return;}
        hole=Number(choice.value);dirty=false;render();content.querySelector('select').focus();
      };
      const chooser=el('label',t('Bahn wählen','Choose a hole'));
      chooser.append(choice);
      content.replaceChildren(head,chooser);
      if(d.pars[index]!=null) content.append(el('p','Par '+d.pars[index],'bb-par'));
      const m=d.metrics[index];
      const stats=el('div','','bb-metrics');
      for (const [title,value] of [[t('Persönliche Bestleistung','Personal best'),m?.best],[t('Ø Schläge','Average strokes'),m?.avg]]) {
        const x=el('div');x.append(el('small',title),el('strong',value==null?'–':formatter.format(value)));stats.append(x);
      }
      content.append(stats);
      if (opts.openScorecard && m?.bestRound) {
        const history=el('details'), summary=el('summary',t('Archivierte Scorekarten','Archived scorecards'));
        history.append(summary);
        history.append(btn(t('Bestleistung ansehen','View best scorecard'),()=>opts.openScorecard(m.bestRound)));
        for (const r of m.recent.filter(r=>r!==m.bestRound))
          history.append(btn(t('Scorecard öffnen','Open scorecard')+' · '+clean(r.date),()=>opts.openScorecard(r)));
        content.append(history);
      }
      if (opts.openGps&&d.course&&(!opts.hasGps||opts.hasGps(d.course,hole)))
        content.append(btn(t('GPS für diese Bahn öffnen','Open GPS for this hole'),()=>opts.openGps(d.course,hole)));
      const form=el('form'), status=el('p','','bb-status');status.setAttribute('role','status');
      for (const [key,[de,english]] of Object.entries(fields)) {
        const l=el('label',t(de,english)), input=el('textarea');input.maxLength=maxText;
        input.rows=key==='clubs'?1:2;input.value=previous?.[key]||'';
        input.oninput=()=>{dirty=true;}; fieldsUi[key]=input;
        l.append(input);form.append(l);
      }
      const file=el('input');file.type='file';file.accept='image/*';
      const photoLabel=el('label',t('Eigenes Foto hinzufügen','Add your photo')); photoLabel.append(file);
      const gallery=el('div','','bb-photos');
      function paintPhotos() {
        gallery.replaceChildren();
        photoLabel.hidden=photos.length>=maxPhotos;
        photos.forEach((img,i)=>{
          const item=el('div'), pic=el('img');
          pic.src=img;pic.alt=t('Eigenes Bahnfoto ','Your hole photo ')+(i+1);
          item.append(pic,btn(t('Foto entfernen','Remove photo'),()=>{
            photos.splice(i,1);dirty=true;paintPhotos();file.focus();
          }));gallery.append(item);
        });
      }
      file.onchange=async ()=>{
        if (busy||!file.files.length||photos.length>=maxPhotos) return;
        busy=true;file.disabled=true;
        try {
          const photo=await compress(file.files[0]);
          if (!host.contains(form)) return;
          photos.push(photo);dirty=true;paintPhotos();
          status.textContent=t('Foto zum Entwurf hinzugefügt.','Photo added to draft.');
        } catch {
          status.textContent=t('Dieses Foto konnte nicht verarbeitet werden. Versuche ein kleineres Bild.','Could not process this photo. Try a smaller image.');
        } finally {file.value=''; file.disabled=false;busy=false;}
      };
      paintPhotos();
      const save=el('button',t('Bahnnotizen speichern','Save hole notes'));save.type='submit';
      form.append(photoLabel,gallery,save,status);
      form.onsubmit=async event=>{
        event.preventDefault();if(busy)return;
        let latest=read().filter(e=>e.key!==d.key||e.hole!==hole);
        const entry={key:d.key,hole,name:d.name,numbers:d.numbers,country:d.country,label:d.label,location:d.location,photos};
        for(const [k,input] of Object.entries(fieldsUi)) entry[k]=input.value.trim();
        if(photos.length||Object.keys(fields).some(k=>entry[k])) latest.push(entry);
        busy=true;save.disabled=true;
        try {
          const next=validateEntries(latest);
          if(await opts.saveEntries(next)===false) throw new Error('storage');
          dirty=false;status.textContent=t('Gespeichert.','Saved.');
        } catch {
          status.textContent=t('Speichern fehlgeschlagen. Prüfe den freien Speicher oder entferne ein Foto.','Could not save. Check free space or remove a photo.');
        } finally {busy=false;save.disabled=false;}
      };
      content.append(form);
    }
    return {canClose:guard};
  }
  return {mount,collect,validateEntries,compress};
});
