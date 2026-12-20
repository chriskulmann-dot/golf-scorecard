/* Optional, personal round notes. Nothing here reads or writes handicap inputs. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.GolfShotStats=api;
})(globalThis,function(){
'use strict';
const FIELD='shotStatsV1';
const TYPES=Object.freeze({fairway:['hit','left','right'],gir:[true,false],putts:null,bunker:null,penalty:null,upDown:[true,false],sandSave:[true,false]});
const FIELDS=Object.keys(TYPES);
const LABELS={
  fairway:['Fairway','Fairway'],gir:['Grün in Regulation (GIR)','Green in regulation (GIR)'],
  putts:['Putts','Putts'],bunker:['Bunkerschläge','Bunker shots'],penalty:['Strafschläge','Penalty strokes'],
  upDown:['Up & Down','Up and down'],sandSave:['Sand Save','Sand save']
};
const record=x=>!!x&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
function valid(field,value){
  if(!Object.hasOwn(TYPES,field))return false;
  return TYPES[field]?TYPES[field].includes(value):Number.isInteger(value)&&value>=0&&value<=99;
}
const slot=k=>/^(?:[0-9]|1[0-7])$/.test(k);
function validateRound(r){
  if(!r||!Object.hasOwn(r,FIELD))return true;
  const rows=r[FIELD];
  return record(rows)&&Object.keys(rows).every(k=>slot(k)&&record(rows[k])&&Object.keys(rows[k]).every(f=>valid(f,rows[k][f])));
}
function validateBackup(d){
  if(d?.profile&&Object.hasOwn(d.profile,'shotStatsEnabled')&&typeof d.profile.shotStatsEnabled!=='boolean')return false;
  return [d?.round,d?.archiveEditRecovery,...(Array.isArray(d?.archive)?d.archive:[])].every(
    r=>validateRound(r)&&(!Array.isArray(r?.guests)||r.guests.every(validateRound)));
}
function withValue(r,h,f,value){
  if(!validateRound(r)||!Number.isInteger(h)||!slot(String(h))||!Object.hasOwn(TYPES,f)||(value!==undefined&&!valid(f,value)))
    throw new TypeError('Invalid shot statistic');
  const out={...r[FIELD]},row={...out[h]};
  if(value===undefined)delete row[f];else row[f]=value;
  if(Object.keys(row).length)out[h]=row;else delete out[h];
  return out;
}
function holeIndices(r){
  if(!Array.isArray(r?.scores))return [];
  const n=r.scores.length;
  if(n===9||n===18)return Array.from({length:n},(_,i)=>i);
  return [];
}
function holePar(r,h){
  const values=r.c?.pars||[];
  if(r.scores.length===9&&values.length!==9)return undefined;
  return values[h];
}
function analyze(rounds){
  const stats=Object.fromEntries(FIELDS.map(f=>[f,{known:0,total:0}]));
  const details={hit:0,left:0,right:0},byRound=[];
  let holes=0;
  for(const r of rounds||[]){
    if(!validateRound(r)||!r?.[FIELD])continue;
    let n=0;
    for(const h of holeIndices(r)){
      const row=r[FIELD][h];
      if(!row)continue;
      let any=false;
      for(const f of FIELDS){
        const v=row[f];
        if(!valid(f,v))continue;
        if(f==='fairway'){
          // A fairway is only a potential target on known par 4+ holes.
          const par=holePar(r,h);
          if(!Number.isInteger(par)||par<4||par>6)continue;
          details[v]++;
        }
        stats[f].known++;
        stats[f].total+=f==='fairway'?Number(v==='hit'):typeof v==='boolean'?Number(v):v;
        any=true;
      }
      if(any)n++;
    }
    if(n){holes+=n;byRound.push(r);}
  }
  return {stats,fairways:details,holes,rounds:byRound.length};
}
const dtag=/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/;
const dlocal=/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/;
function dateKey(value){
  const s=String(value||'').trim(),a=dtag.exec(s),b=dlocal.exec(s);
  const key=a?[a[1],a[2],a[3]].join('-'):b?[b[3],b[2].padStart(2,'0'),b[1].padStart(2,'0')].join('-'):'';
  const d=new Date(key+'T00:00:00Z');
  return Number.isFinite(+d)&&d.toISOString().slice(0,10)===key?key:'';
}
function filterRounds(rounds,{course='',from='',to='',placeFor=defaultPlace}={}){
  return rounds.filter(r=>{
    if(course&&placeFor(r).key!==course)return false;
    if(!from&&!to)return true;
    const date=dateKey(r.date);
    return !!date&&(!from||date>=from)&&(!to||date<=to);
  });
}
const norm=s=>String(s||'').normalize('NFKD').replace(/\p{Diacritic}/gu,'').trim().toLocaleLowerCase();
function defaultPlace(r){
  const name=r.c?.name||'';
  return {key:norm(name)+'|'+norm(r.c?.country),name};
}
const lang=()=>document.documentElement.lang==='en';
const L=(de,en)=>lang()?en:de;
const label=f=>L(...LABELS[f]);
function elt(tag,value,cls){
  const n=document.createElement(tag);
  if(value!=null)n.textContent=value;
  if(cls)n.className=cls;
  return n;
}
function summaryCard(result){
  const host=elt('div',null,'shot-stats-card');
  if(!result.holes){
    host.append(elt('p',L('Keine erweiterten Schlagdaten für diese Auswahl.','No advanced shot data for this selection.'),'muted'));
    return host;
  }
  const count=L(`${result.rounds} Runden · ${result.holes} Bahnen mit erfassten Angaben`,`${result.rounds} rounds · ${result.holes} holes with recorded details`);
  host.append(elt('p',count,'muted'));
  const dl=elt('dl',null,'shot-stats-summary'),num=new Intl.NumberFormat(L('de-DE','en-GB'),{maximumFractionDigits:1});
  for(const f of FIELDS){
    const {known,total}=result.stats[f],rate=TYPES[f]!==null,cell=elt('div');
    const value=known?(rate?num.format(total/known*100)+' %':num.format(total)):'–';
    cell.append(elt('dt',label(f)),elt('dd',value));
    if(known){
      const note=rate?total+'/'+known:L('Ø '+num.format(total/known)+' · '+known+' Bahnen','Avg '+num.format(total/known)+' · '+known+' holes');
      cell.append(elt('small',note));
      if(f==='fairway')cell.append(elt('small',L('Links ','Left ')+result.fairways.left+L(' · Rechts ',' · Right ')+result.fairways.right));
    }else cell.append(elt('small',L('Keine Angabe','Not recorded')));
    dl.append(cell);
  }
  host.append(dl,elt('p',L('Nur erfasste Angaben zählen. Up & Down und Sand Saves beziehen sich auf markierte Versuche. Die Schlagsummen gelten nur für Bahnen mit Angaben.','Only recorded details count. Up-and-down and sand-save rates use marked attempts. Shot totals cover recorded holes only.'),'muted'));
  return host;
}
function mountStats(host,{rounds=[],placeFor=defaultPlace}={}){
  const groups=new Map();
  for(const r of rounds){
    if(!analyze([r]).holes)continue;
    const p=placeFor(r);
    if(p?.key&&p?.name)groups.set(p.key,p);
  }
  host.setAttribute('translate','no');
  const controls=elt('div',null,'shot-stats-filters'),choice=elt('select'),from=elt('input'),to=elt('input');
  from.type=to.type='date';
  function wrap(c,title){const l=elt('label',title);l.append(c);return l;}
  const all=elt('option',L('Alle Golfplätze','All golf courses'));all.value='';choice.append(all);
  for(const p of [...groups.values()].sort((a,b)=>a.name.localeCompare(b.name,L('de','en')))){
    const opt=elt('option',p.name);opt.value=p.key;choice.append(opt);
  }
  controls.append(wrap(choice,L('Golfplatz','Golf course')),wrap(from,L('Von','From')),wrap(to,L('Bis','To')));
  const results=elt('div');results.setAttribute('aria-live','polite');
  function draw(){
    results.replaceChildren();
    if(from.value&&to.value&&from.value>to.value){
      results.append(elt('p',L('„Bis“ darf nicht vor „Von“ liegen.','The end date cannot be before the start date.')));return;
    }
    results.append(summaryCard(analyze(filterRounds(rounds,{course:choice.value,from:from.value,to:to.value,placeFor}))));
  }
  controls.addEventListener('change',draw);host.replaceChildren(controls,results);draw();
}
const fieldLabels={
  hit:['Getroffen','Hit'],left:['Links verfehlt','Missed left'],right:['Rechts verfehlt','Missed right'],
  true:['Ja','Yes'],false:['Nein','No']
};
const opened=new WeakMap();
function mountHole(host,{round,hole,set,enabled=false,eligible=true}){
  if(!enabled||!eligible||!round||!validateRound(round)||!holeIndices(round).includes(hole))return;
  const row=round[FIELD]?.[hole]||{},details=elt('details',null,'shot-stats-entry');
  details.setAttribute('translate','no');
  details.dataset.shotHole=String(hole+1);
  const entry=elt('div',null,'shot-stats-grid');
  const summary=elt('summary');
  const caption=()=>{summary.textContent=L('Schlagstatistik','Shot tracking');const n=Object.keys(round[FIELD]?.[hole]||{}).length;if(n)summary.append(elt('span',' · '+n));};
  caption();details.append(summary,entry);
  details.open=opened.get(round)===hole;
  details.ontoggle=()=>{
    if(details.open)opened.set(round,hole);
    else if(opened.get(round)===hole)opened.delete(round);
  };
  for(const f of FIELDS){
    const par=holePar(round,hole);
    if(f==='fairway'&&(!Number.isInteger(par)||par<4||par>6))continue;
    const l=elt('label',label(f)),opts=TYPES[f];
    const control=elt(opts?'select':'input');
    control.dataset.shotField=f;
    if(opts){
      const unknown=elt('option',L('Keine Angabe','Not recorded'));unknown.value='';control.append(unknown);
      for(const v of opts){const o=elt('option',L(...fieldLabels[v]));o.value=String(v);control.append(o);}
    }else{
      control.type='number';control.inputMode='numeric';control.min='0';control.max='99';control.step='1';control.placeholder='–';
    }
    control.value=row[f]===undefined?'':String(row[f]);
    control.onchange=()=>{
      const next=control.value===''?undefined:opts?opts.find(v=>String(v)===control.value):Number(control.value);
      if(!control.checkValidity()||(next!==undefined&&!valid(f,next))||set(hole,f,next)!==true){
        const old=round[FIELD]?.[hole]?.[f];
        control.value=old===undefined?'':String(old);
      }
      caption();
    };
    l.append(control);entry.append(l);
  }
  details.append(elt('p',L('Leer lassen, wenn du es nicht erfasst hast. Bei Up & Down und Sand Save gilt „Nein“ nur für einen misslungenen Versuch.','Leave blank if you did not track it. For an up-and-down or sand save, choose “No” only after an unsuccessful attempt.'),'muted'));
  const next=host.querySelector('.hole-players + .hole-nav');
  if(next)next.before(details);else host.append(details);
}
function mountRound(host,round){
  const x=analyze([round]);
  if(!x.holes)return;
  const d=elt('details',null,'shot-stats-round');
  d.setAttribute('translate','no');
  d.append(elt('summary',L('Schlagstatistik dieser Runde','Shot statistics for this round')),summaryCard(x));
  host.append(d);
}
function bindApp(){
  function save(object,field,value){
    if(!object)return false;
    const previous=object[field],had=Object.hasOwn(object,field);
    try{
      if(value===undefined)delete object[field];
      else object[field]=value;
      localStorage.setItem('golfExperience1',JSON.stringify(data));
    }catch{
      if(had)object[field]=previous;
      else delete object[field];
      alert(L('Schlagstatistik konnte nicht gespeichert werden. Deine Daten wurden nicht geändert.','Shot tracking could not be saved. Your data was not changed.'));
      return false;
    }
    try{if(typeof golfBackupUI==='function')golfBackupUI();}catch{}
    return true;
  }
  const isOwn=r=>!!data.profile?.id&&r?.ownerId===data.profile.id;
  function drawSetting(){
    const old=$('golfShotPreference');
    old?.remove();
    if(!data.profile?.id)return;
    const d=elt('details',null,'shot-stats-preference setup-group');
    d.id='golfShotPreference';d.open=!!old?.open;d.setAttribute('translate','no');
    const c=elt('input');c.type='checkbox';c.checked=data.profile.shotStatsEnabled===true;
    c.onchange=()=>{
      const p=data.profile;
      if(!save(p,'shotStatsEnabled',c.checked?true:undefined))c.checked=p?.shotStatsEnabled===true;
    };
    const label=elt('label');label.append(c,document.createTextNode(L('Erweiterte Scoreeingabe aktivieren','Enable advanced score entry')));
    d.append(elt('summary',L('Schlagstatistik','Shot tracking')),label,elt('p',L('Ergänzt auf Wunsch pro Bahn Angaben zu Fairway, Grün, Putts und mehr. Bereits erfasste Werte bleiben beim Ausschalten erhalten.','Optionally record fairways, greens, putts and more on each hole. Turning this off keeps any details already recorded.'),'muted'));
    const after=$('settings')?.querySelector('h2');
    const guestPrefs=$('guestShotSettings');if(guestPrefs)guestPrefs.replaceChildren(d);else after?.after(d);
  }
  const previousShow=show;
  show=function(id){previousShow(id);if(id==='settings')drawSetting();};
  const previousView=viewRound;
  viewRound=function(i,selected){
    previousView(i,selected);
    const r=selected||data.archive[i];
    if(isOwn(r))mountRound($('archiveViewBody'),r);
  };
  const observer=new MutationObserver(()=>{
    if(!$('settings').hidden)drawSetting();
  });
  observer.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  drawSetting();
  return Object.freeze({
    hole(host,round,h){
      mountHole(host,{
        round,hole:h,enabled:data.profile?.shotStatsEnabled===true,eligible:isOwn(round)&&round===data.round,
        set(hole,f,value){
          if(round!==data.round||!isOwn(round))return false;
          const next=withValue(round,hole,f,value);
          return save(round,FIELD,Object.keys(next).length?next:undefined);
        }
      });
    }
  });
}
return Object.freeze({FIELD,validateRound,validateBackup,withValue,analyze,dateKey,filterRounds,mountStats,mountHole,mountRound,bindApp});
});
