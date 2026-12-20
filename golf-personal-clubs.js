(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GolfPersonalClubs = api;
})(globalThis, function() {
  'use strict';
  const MAX_CLUBS = 50, MAX_SHOTS = 500, DAY = 86400000;
  const types = {
    driver:['Driver','Driver'], wood:['Holz','Fairway wood'], hybrid:['Hybrid','Hybrid'],
    iron:['Eisen','Iron'], wedge:['Wedge','Wedge'], putter:['Putter','Putter'], other:['Sonstiges','Other']
  };
  const finite = (v,min,max) => Number.isFinite(v) && v >= min && v <= max;
  const idValid = s => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(s);
  const validText = (s, max, required=false) => typeof s === 'string' && s.length <= max && (!required || !!s.trim());
  const exact = (obj, keys) => !!obj && typeof obj === 'object' && !Array.isArray(obj) &&
    Object.keys(obj).every(k => keys.includes(k));
  function validateShot(s) {
    return exact(s,['id','source','time','meters','startAccuracy','endAccuracy']) && idValid(s.id) &&
      finite(s.time,0,8640000000000000) && finite(s.meters,0.1,550) &&
      ((s.source === 'manual' && s.startAccuracy === undefined && s.endAccuracy === undefined) ||
       (s.source === 'gps' && finite(s.startAccuracy,0,20) && finite(s.endAccuracy,0,20) &&
        s.meters > s.startAccuracy + s.endAccuracy));
  }
  function validateClubs(clubs) {
    if (!Array.isArray(clubs) || clubs.length > MAX_CLUBS) return false;
    const clubsSeen = new Set(), shotsSeen = new Set();
    for (const c of clubs) {
      if (!exact(c,['id','type','brand','model','loft','reference','shots']) || !idValid(c.id) ||
          clubsSeen.has(c.id) || !Object.hasOwn(types,c.type) || !validText(c.brand,60) ||
          !validText(c.model,80,true) || !(c.loft === null || finite(c.loft,0,80)) ||
          !(c.reference === null || finite(c.reference,0.1,550)) || !Array.isArray(c.shots) ||
          c.shots.length > MAX_SHOTS) return false;
      clubsSeen.add(c.id);
      for (const s of c.shots) {
        if (!validateShot(s) || shotsSeen.has(s.id)) return false;
        shotsSeen.add(s.id);
      }
    }
    return true;
  }
  const meters = (v, u) => v * (u === 'yd' ? .9144 : 1);
  const inUnit = (v,u) => v / (u === 'yd' ? .9144 : 1);
  const mean = a => a.length ? a.reduce((x,y)=>x+y,0)/a.length : null;
  const median = a => {
    if (!a.length) return null;
    const v = [...a].sort((a,b)=>a-b), i = Math.floor(v.length/2);
    return v.length%2 ? v[i] : (v[i-1]+v[i])/2;
  };
  function statistics(club) {
    const samples = (club?.shots || []).filter(validateShot).sort((a,b) => a.time-b.time), v = samples.map(x=>x.meters);
    const timeline=samples.map((s,i)=>({time:s.time,meters:s.meters,mean5:i>=4?mean(v.slice(i-4,i+1)):null}));
    return { count:v.length, average:mean(v), typical:median(v), max:v.length?Math.max(...v):null,
      trend:v.length>=10?mean(v.slice(-5))-mean(v.slice(-10,-5)):null,timeline };
  }
  function recommendation(clubs, target, now=Date.now()) {
    if (!finite(target,30,350) || !Number.isFinite(now) || !validateClubs(clubs)) return null;
    const options=[];
    for (const c of clubs) {
      if(c.type==='putter') continue;
      const samples=c.shots.filter(s=>s.source==='gps'&&s.time<=now&&s.time>=now-180*DAY&&
        s.startAccuracy<=8&&s.endAccuracy<=8&&s.startAccuracy+s.endAccuracy<=Math.min(12,.12*s.meters))
        .sort((a,b)=>b.time-a.time).slice(0,20);
      if(samples.length<5) continue;
      const typical=median(samples.map(s=>s.meters)), mad=median(samples.map(s=>Math.abs(s.meters-typical)));
      if(mad>Math.max(7,typical*.09)) continue;
      // Don't suggest a club well outside the player's normal range.
      const difference=Math.abs(target-typical);
      if(difference>Math.max(8,typical*.1)) continue;
      options.push({club:c,typical,difference,samples:samples.length});
    }
    return options.sort((a,b)=>a.difference-b.difference||b.samples-a.samples)[0]||null;
  }
  function uid() { return globalThis.crypto?.randomUUID?.() ?? (Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)); }
  function addShot(clubs,id,shot) {
    if (!validateClubs(clubs) || !validateShot(shot) || !clubs.some(c=>c.id===id)) return null;
    const next=clubs.map(c=>c.id===id?{...c,shots:[...c.shots,shot]}:c);
    return validateClubs(next)?next:null;
  }
  function gpsShot(result,time=Date.now(),id=uid()) {
    const s={id,time,source:'gps',meters:result?.distance,startAccuracy:result?.startAccuracy,endAccuracy:result?.endAccuracy};
    return validateShot(s)?s:null;
  }
  const E=(tag,s)=>{const e=document.createElement(tag);if(s!=null)e.textContent=s;return e;};
  const button=(s,action)=>{const b=E('button',s);b.type='button';b.className='secondary';b.onclick=action;return b;};
  const number=v=>String(v).trim()===''?null:/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(String(v).trim())?Number(String(v).trim().replace(',','.')):NaN;
  function mount(host, options) {
    const owner=options.getState().ownerId, en=options.lang?.()==='en'||(options.lang==null&&document.documentElement.lang==='en');
    const T=(de,enText)=>en?enText:de, fmt=new Intl.NumberFormat(en?'en':'de',{maximumFractionDigits:1});
    let unit=options.unit?.()==='yd'?'yd':'m';
    let selected=null;
    const panel=E('section');panel.className='gpc-panel';
    const status=E('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
    const body=E('div');
    host.replaceChildren(panel);
    panel.append(status,body);
    const current=()=>{
      const x=options.getState();
      return x.ownerId===owner&&owner&&validateClubs(x.clubs)?x.clubs:null;
    };
    function store(next) {
      if (!current() || !validateClubs(next) || options.saveClubs(next,owner)!==true) {
        status.textContent=T('Nicht gespeichert. Prüfe deine Eingabe und den freien Speicher.','Not saved. Check your input and available storage.');
        return false;
      }
      status.textContent=T('Gespeichert.','Saved.');
      return true;
    }
    const d=v=>v===null?'—':fmt.format(inUnit(v,unit))+' '+unit;
    const date=t=>new Date(t).toLocaleDateString(en?'en-GB':'de-DE');
    function field(host,label,value='',type='text',max=80) {
      const a=E('label',label), input=E('input');
      input.type=type;input.value=value??'';input.maxLength=max; a.append(input);host.append(a);return input;
    }
    function render() {
      const clubs=current();
      body.replaceChildren();
      if(!clubs){body.append(E('p',owner?T('Schlägerdaten konnten nicht geladen werden.','Could not load clubs.'):T('Lege zuerst ein Profil an.','Set up a profile first.')));return;}
      const bar=E('div');bar.className='gpc-actions';
      const toggle=button(T('Einheit: ','Unit: ')+unit,()=>{unit=unit==='m'?'yd':'m';render();});
      const add=button(T('＋ Schläger hinzufügen','＋ Add a club'),()=>editor(null));
      add.disabled=clubs.length>=MAX_CLUBS;
      bar.append(toggle,add);
      body.append(bar);
      if(!clubs.length)body.append(E('p',T('Füge einen Schläger hinzu und trage deine Schlagweite ein.','Add a club and enter your shot distance.')));
      for(const c of clubs) {
        const acc=E('details');acc.className='gpc-card';acc.open=selected===c.id;
        const name=[c.brand,c.model].filter(Boolean).join(' ');
        const st=statistics(c);
        acc.append(E('summary',types[c.type][en?1:0]+' · '+name+(c.loft===null?'':' · '+fmt.format(c.loft)+'°')));
        const top=E('div');top.className='gpc-metrics';
        for(const [label,v] of [
          [T('Eigener Richtwert','Personal estimate'),c.reference],
          [T('Durchschnitt','Average'),st.average],[T('Typisch (Median)','Typical (median)'),st.typical],
          [T('Maximum','Maximum'),st.max]
        ]){
          const box=E('div');box.append(E('small',label),E('strong',d(v)));top.append(box);
        }
        acc.append(top,E('p',st.count+' '+T('Schläge (manuell und GPS)','shots (manual and GPS)')));
        acc.append(E('p',st.trend===null?
          T('Ein Vergleich der letzten 5 mit den 5 davor ist ab 10 Schlägen möglich.','The latest 5 shots can be compared with the previous 5 once you log 10 shots.'):
          T('Letzte 5 gegenüber den 5 davor: ','Last 5 versus the previous 5: ')+(st.trend>0?'+':'')+d(st.trend)));
        const actions=E('div');actions.className='gpc-actions';
        actions.append(button(T('Bearbeiten','Edit'),()=>editor(c)),button(T('Schlag eintragen','Log a shot'),()=>manual(c)),
          button(T('Schläger löschen','Delete club'),()=>{
            if(confirm(T('Diesen Schläger und seine Schlagweiten löschen?','Delete this club and its shot distances?'))&&
                store(current().filter(x=>x.id!==c.id))){selected=null;render();}
          }));
        acc.append(actions);
        if(st.timeline.length) {
          const log=E('details');log.className='gpc-card';
          log.append(E('summary',T('Schlagweitenverlauf','Shot distance history')));
          log.ontoggle=()=>{
            if(!log.open||log.childElementCount>1)return;
            const list=E('ul');list.className='gpc-log';
            const max=Math.max(1,st.max);
            for(const s of [...c.shots].sort((a,b)=>b.time-a.time)) {
              const row=E('li'), meter=E('meter');meter.min=0;meter.max=max;meter.value=s.meters;
              const descr=T('Schlagweite ','Shot distance ')+d(s.meters);meter.setAttribute('aria-label',descr);
              row.append(E('div',date(s.time)+' · '+d(s.meters)+' · '+(s.source==='gps'?'GPS':T('Manuell','Manual'))),meter,
                button(T('Schlag löschen','Delete shot'),()=>{
                  if(confirm(T('Diesen Schlag löschen?','Delete this shot?'))&&
                    store(current().map(x=>x.id===c.id?{...x,shots:x.shots.filter(v=>v.id!==s.id)}:x))){selected=c.id;render();}
                }));
              list.append(row);
            }
            log.append(list);
          };
          acc.append(log);
        }
        body.append(acc);
      }
    }
    function editForm(title) {
      body.replaceChildren();
      const h=E('h3',title),f=E('form');f.className='gpc-form';
      body.append(h,f);return f;
    }
    function formActions(f,callback) {
      const a=E('div');a.className='gpc-actions';const submit=E('button',T('Speichern','Save'));submit.type='submit';
      a.append(submit,button(T('Abbrechen','Cancel'),()=>{status.textContent='';render();}));f.append(a);
      f.onsubmit=e=>{e.preventDefault();callback();};
      f.querySelector('input,select')?.focus();
    }
    function editor(c) {
      const f=editForm(c?T('Schläger bearbeiten','Edit club'):T('Schläger hinzufügen','Add a club'));
      const typeField=E('label',T('Schlägertyp','Club type')),type=E('select');
      for(const [k,names] of Object.entries(types)){
        const o=E('option',names[en?1:0]);o.value=k;type.append(o);
      }
      type.value=c?.type??'driver';typeField.append(type);f.append(typeField);
      const brand=field(f,T('Hersteller (optional)','Brand (optional)'),c?.brand,'text',60);
      const model=field(f,T('Modell oder Bezeichnung','Model or label'),c?.model);model.required=true;
      const loft=field(f,T('Loft in ° (optional)','Loft in ° (optional)'),c?.loft);loft.inputMode='decimal';
      const ref=field(f,T('Eigener Richtwert','Personal estimate')+' ('+unit+')',c?.reference==null?'':Number(inUnit(c.reference,unit).toFixed(4)));ref.inputMode='decimal';
      formActions(f,()=>{
        const l=number(loft.value), r=number(ref.value), live=current();
        if(!live)return;
        const liveClub=live.find(x=>x.id===c?.id);
        if(c&&!liveClub){status.textContent=T('Dieser Schläger ist nicht mehr vorhanden.','This club no longer exists.');return;}
        const x={id:c?.id??uid(),type:type.value,brand:brand.value.trim(),model:model.value.trim(),
          loft:l,reference:r===null?null:meters(r,unit),shots:liveClub?.shots??[]};
        // Preserve an untouched reference exactly, even after toggling units.
        if(liveClub&&String(ref.value)===String(c.reference==null?'':Number(inUnit(c.reference,unit).toFixed(4))))x.reference=liveClub.reference;
        if(store(c?live.map(v=>v.id===c.id?x:v):[...live,x])){selected=x.id;render();}
      });
    }
    function manual(c) {
      const f=editForm(T('Schlag eintragen','Log a shot')+' · '+c.model);
      const dist=field(f,T('Schlagweite','Distance')+' ('+unit+')');dist.inputMode='decimal';dist.required=true;
      formActions(f,()=>{
        const next=addShot(current(),c.id,{id:uid(),time:Date.now(),source:'manual',meters:meters(number(dist.value),unit)});
        if(next&&store(next)){selected=c.id;render();}
        else if(!next)status.textContent=T('Gib eine gültige Distanz ein. Pro Schläger sind bis zu 500 Schläge möglich.','Enter a valid distance. Each club can store up to 500 shots.');
      });
    }
    render();
  }
  return {mount,validateClubs,validateShot,statistics,recommendation,addShot,gpsShot,types};
});
