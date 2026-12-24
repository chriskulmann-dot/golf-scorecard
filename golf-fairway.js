/* Fairway Top 100 – personal, offline pilot. No network or scorecard mutations. */
(function(root){
'use strict';
const quality=[['Architektur','Architecture',25],['Abwechslung','Variety',25],['Landschaft','Landscape',20],['Pflegezustand am Spieltag','Condition on the day',20],['Spielerische Fairness','Playing fairness',10]];
const experience=[['Spielspaß','Enjoyment',30],['Ruhe und Entspannung','Peace and relaxation',25],['Spielfluss ohne Zeitdruck','Pace without pressure',20],['Gastfreundschaft','Hospitality',15],['Selbstbestimmung','Freedom to play',10]];
const criteria=[...quality,...experience];
const validScores=a=>Array.isArray(a)&&a.length===10&&a.every(n=>Number.isInteger(n)&&n>=0&&n<=10);
const money=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=1000000;
const str=(x,n)=>typeof x==='string'&&x.length<=n;
const dateOK=x=>{if(!str(x,10)||!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(x))return x==='';const d=new Date(x.length===4?x+'-01-01':x.length===7?x+'-01':x);return !Number.isNaN(+d)&&d.toISOString().slice(0,x.length)===x;};
const textDate=x=>String(x??'').replace(/^(\d{2})\.(\d{2})\.(\d{4})$/,'$3-$2-$1');
const keySafe=s=>str(s,180)&&s.length>0&&!['__proto__','constructor','prototype'].includes(s);
const valid=r=>r&&typeof r==='object'&&!Array.isArray(r)&&keySafe(r.id)&&str(r.courseKey,500)&&r.courseKey.length>0&&str(r.name,250)&&r.name.trim().length>0&&str(r.country,150)&&dateOK(r.date)&&['round','historical'].includes(r.source)&&str(r.roundRef,3000)&&(r.source==='round'?!!r.roundRef&&r.date.length===10:!r.roundRef)&&validScores(r.scores)&&['9','18','unknown'].includes(r.holes)&&['regular','discount','complimentary','unknown'].includes(r.priceType)&&str(r.currency,3)&&/^[A-Z]{3}$/.test(r.currency)&&(r.paid===null||money(r.paid))&&(r.worth===null||money(r.worth))&&(r.priceType!=='complimentary'||r.paid===null||r.paid===0)&&str(r.note,1000)&&str(r.created,35)&&str(r.updated,35)&&r.version===1;
function validate(rows){return Array.isArray(rows)&&rows.length<=3000&&rows.every(valid)&&new Set(rows.map(r=>r.id)).size===rows.length&&new Set(rows.filter(r=>r.source==='round').map(r=>r.roundRef)).size===rows.filter(r=>r.source==='round').length;}
function calculate(r){
 if(!validScores(r.scores))return null;
 const q=quality.reduce((a,c,i)=>a+c[2]*r.scores[i]/10,0),e=experience.reduce((a,c,i)=>a+c[2]*r.scores[i+5]/10,0);
 const value=money(r.paid)&&r.paid>0&&money(r.worth)?r.worth/r.paid*100:null;
 return {quality:q,experience:e,value,overall:value===null?null:q*.4+e*.4+Math.min(value/2,100)*.2};
}
function rank(rows,mode='overall',holes='all'){
 const groups=new Map();
 for(const r of rows){if(holes!=='all'&&r.holes!==holes)continue;const m=calculate(r);if(!m)continue;const g=groups.get(r.courseKey)||{name:r.name,country:r.country,key:r.courseKey,rows:[],values:{quality:[],experience:[],value:[],overall:[]}};g.rows.push(r);for(const k of Object.keys(g.values))if(m[k]!==null)g.values[k].push(m[k]);groups.set(r.courseKey,g);}
 const average=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null;
 return [...groups.values()].map(g=>({...g,metrics:Object.fromEntries(Object.entries(g.values).map(([k,a])=>[k,average(a)])),count:g.values[mode].length})).sort((a,b)=>(b.metrics[mode]??-1)-(a.metrics[mode]??-1)||a.name.localeCompare(b.name));
}
const core={quality,experience,calculate,validate,rank,textDate};
if(typeof module==='object'&&module.exports){module.exports=core;return;}
const t=(de,en)=>document.documentElement.lang==='en'?en:de;
const n=(tag,txt,attrs={})=>{const x=document.createElement(tag);if(txt!=null)x.textContent=txt;for(const [k,v] of Object.entries(attrs))x.setAttribute(k,String(v));return x;};
const btn=(txt,fn,cls='secondary')=>{const x=n('button',txt,{type:'button',class:cls});x.onclick=fn;return x;};
const fmt=x=>x==null?'–':new Intl.NumberFormat(t('de-DE','en-GB'),{maximumFractionDigits:1}).format(x);
const labels={quality:['Platzqualität','Course quality'],experience:['Golferlebnis','Golf experience'],value:['Fairway Value Index','Fairway Value Index'],overall:['Gesamtwertung','Overall rating']};
const label=k=>t(...labels[k]);
const refBase=r=>r.fairwayRoundId?JSON.stringify([r.ownerId,'fairway',r.fairwayRoundId]):JSON.stringify([r.ownerId,r.dgvRound?.roundId||r.garminId||r.id||r.roundId||null,textDate(r.date),r.c?.name,r.c?.tee,r.holeCount||r.scores?.length,r.nineSide||'']);
function refFor(r,rounds){const base=refBase(r),same=rounds.filter(x=>refBase(x)===base);if(r.fairwayRoundId||r.dgvRound?.roundId||r.garminId||r.id||r.roundId)return same.length===1?base:'';const extended=JSON.stringify([base,r.scores]);return same.filter(x=>JSON.stringify([base,x.scores])===extended).length===1?extended:'';}
function context(){
 const p=root.GolfPersonal, owner=data.profile?.id;
 const {rounds,roster}=p.records();
 const places=[...roster.allCourses.values()].map(v=>({courseKey:v.key,name:v.name,country:v.rawCountry||v.country||'',location:v.location||''})).filter(v=>v.courseKey&&v.name);
 const byKey=new Map(places.map(v=>[v.courseKey,v]));
 return {owner,rows:p.read('fairway')||[],places,rounds:rounds.flatMap(r=>{
  const place=roster.courseByRound.get(r),ref=refFor(r,rounds),date=textDate(r.date);
  return place&&ref&&date.length===10&&dateOK(date)?[{r,ref,date,place:byKey.get(place.key),holes:String((r.holeCount===9||r.scores?.length===9)?9:18)}]:[];
 }).filter(x=>x.place)};
}
function open(trigger,preferred=null){
 if(!root.GolfPersonal)return;
 root.GolfPersonal.openPanel('Fairway Top 100',trigger,(host)=>{
  host.classList.add('fairway-rating');
  if(!data.profile?.id){host.append(n('p',t('Bitte zuerst ein persönliches Profil einrichten.','Set up a personal profile first.')));return;}
  const owner=data.profile.id;let dirty=false, mode='overall',holeFilter='all';
  const canClose=()=>!dirty||confirm(t('Nicht gespeicherte Bewertung verwerfen?','Discard unsaved rating?'));
  function list(){
   dirty=false;host.replaceChildren();
   const ctx=context();
   host.append(n('p',t('Deine persönliche Rangliste. Nur auf diesem Gerät – keine Veröffentlichung.','Your personal ranking. On this device only – no publication.')));
   const actions=n('div',null,{class:'fw-actions'});
   actions.append(btn(t('＋ Runde bewerten','＋ Rate a round'),()=>form(null,null,false)),btn(t('＋ Früheren Besuch bewerten','＋ Rate a past visit'),()=>form(null,null,true)));host.append(actions);
   const filter=n('div',null,{class:'fw-actions'});
   const mkSelect=(options,v,change)=>{const s=n('select');for(const [value,name] of options)s.append(n('option',name,{value}));s.value=v;s.onchange=()=>change(s.value);return s;};
   const s1=mkSelect(Object.keys(labels).map(k=>[k,label(k)]),mode,v=>{mode=v;list();});s1.setAttribute('aria-label',t('Ranglisten-Kriterium','Ranking criterion'));
   const s2=mkSelect([['all',t('Alle Runden','All rounds')],['18','18 '+t('Loch','holes')],['9','9 '+t('Loch','holes')]],holeFilter,v=>{holeFilter=v;list();});s2.setAttribute('aria-label',t('Lochanzahl','Hole count'));filter.append(s1,s2);host.append(filter);
   host.append(n('p',t('Je Platz zählt der Mittelwert seiner Bewertungen. Ohne Preisangabe keine Gesamtwertung.','Each course uses its average ratings. No overall rating without a price.')));
   const groups=rank(ctx.rows,mode,holeFilter);
   if(!groups.length)host.append(n('p',t('Noch keine Bewertungen für diese Auswahl.','No ratings for this selection yet.')));
   for(const [i,g] of groups.slice(0,100).entries()){
    const card=n('article',null,{class:'fw-card'}),h=n('h3',(g.metrics[mode]==null?'–':String(i+1)+'.')+' '+g.name);
    card.append(h,n('p',[g.country, g.rows.length+' '+t('Bewertungen','ratings'),g.count+' '+t('mit diesem Index','with this index')].filter(Boolean).join(' · ')));
    const stats=n('div',null,{class:'fw-stats'});for(const k of Object.keys(labels)){const a=n('div');a.append(n('small',label(k)),n('strong',fmt(g.metrics[k])));stats.append(a);}card.append(stats);
    const reviews=n('details');reviews.append(n('summary',t('Bewertungen ansehen / bearbeiten','View / edit ratings')));
    for(const r of g.rows.slice().sort((a,b)=>b.date.localeCompare(a.date)||b.updated.localeCompare(a.updated))){
     const row=n('div',null,{class:'fw-review'});
     const linked=r.source==='round'&&ctx.rounds.some(x=>x.ref===r.roundRef);
     row.append(n('p',(r.date||t('Datum unbekannt','Date unknown'))+' · '+(r.source==='historical'?t('Historisch','Historical'):linked?t('Scorekarte verknüpft','Scorecard linked'):t('Scorekarte nicht mehr zuordenbar','Scorecard no longer matched'))+' · '+fmt(calculate(r).overall)),btn(t('Bearbeiten','Edit'),()=>form(r)),btn(t('Löschen','Delete'),()=>{
      if(!confirm(t('Diese Bewertung löschen? Die Scorekarte bleibt bestehen.','Delete this rating? The scorecard will remain.')))return;
      const current=context();if(root.GolfPersonal.save('fairway',current.rows.filter(x=>x.id!==r.id),owner))list();else alert(t('Speichern fehlgeschlagen.','Save failed.'));
     }));
     reviews.append(row);
    }card.append(reviews);host.append(card);
   }
  }
  function form(old,preferredRound=null,historical=false){
   const ctx=context();host.replaceChildren();dirty=false;
   const f=n('form'),title=n('h3',old?t('Bewertung bearbeiten','Edit rating'):t('Golfplatz bewerten','Rate a course'));host.append(title,f);
   const add=(caption,input)=>{const l=n('label',caption);l.append(input);f.append(l);return input;};
   const sel=(opts)=>{const e=n('select');for(const [value,txt] of opts)e.append(n('option',txt,{value}));return e;};
   const input=(type,value,attrs={})=>{const e=n('input',null,{type,...attrs});e.value=value??'';return e;};
   const fieldMode=old?old.source:historical?'historical':'round';
   const choices=ctx.rounds.filter(x=>!ctx.rows.some(r=>r.source==='round'&&r.roundRef===x.ref&&r.id!==old?.id));
   const picker=fieldMode==='round'?add(t('Gespielte Scorekarte','Played scorecard'),sel([['',t('Bitte auswählen','Select')],...choices.map((x,i)=>[String(i),x.place.name+' · '+x.date+' · '+x.r.c.tee])])):add(t('Bespielter Golfplatz','Played course'),sel([['',t('Bitte auswählen','Select')],...ctx.places.map((x,i)=>[String(i),x.name+(x.country?' · '+x.country:'')])]));
   if(!old&&fieldMode==='round'&&!choices.length)f.append(n('p',t('Keine noch unbewertete, eindeutig zuordenbare Scorekarte. Du kannst stattdessen einen früheren Besuch bewerten.','No unrated, uniquely identifiable scorecard. You can rate a past visit instead.')));
   if(old){picker.disabled=true;const chosen=fieldMode==='round'?choices.findIndex(x=>x.ref===old.roundRef):ctx.places.findIndex(x=>x.courseKey===old.courseKey);if(chosen>=0)picker.value=String(chosen);else picker.replaceChildren(n('option',old.name,{value:''}));}
   else if(preferredRound){const index=choices.findIndex(x=>x.r===preferredRound);if(index>=0)picker.value=String(index);}
   const historicalDate=fieldMode==='historical'?add(t('Spieldatum (TT nicht erforderlich: JJJJ, JJJJ-MM oder JJJJ-MM-TT; leer = unbekannt)','Date played (YYYY, YYYY-MM or YYYY-MM-DD; blank = unknown)'),input('text',old?.date,{maxlength:10,placeholder:'2025-08'})):null;
   const holes=fieldMode==='historical'?add(t('Lochanzahl','Hole count'),sel([['unknown',t('Unbekannt','Unknown')],['18','18'],['9','9']])):null;if(holes)holes.value=old?.holes||'unknown';
   const scores=[];
   for(const [i,c] of criteria.entries()){
    if(i===0||i===5)f.append(n('h3',i===0?label('quality'):label('experience')));
    const e=sel([['',t('Bitte bewerten','Please rate')],...Array.from({length:11},(_,v)=>[String(v),String(v)+' / 10'])]);if(old)e.value=String(old.scores[i]);scores.push(add(t(c[0],c[1])+' · '+c[2]+' %',e));
   }
   f.append(n('h3',t('Preis und Gegenwert','Price and value')),n('p',t('Bitte Preis für die gespielte Runde einschließlich Pflichtcart / Pflichtcaddie. Beide Beträge in derselben Währung. Freirunden ohne Wertindex.','Include compulsory cart/caddie in round price. Enter both amounts in the same currency. Complimentary rounds have no value index.')));
   const currencies=['EUR','USD','GBP','CAD','AUD','CHF','ANG','XCG','DOP','SEK','NOK','DKK','JPY','ZAR','NZD','MXN','AED','BBD','XCD','AWG'];
   if(old&&!currencies.includes(old.currency))currencies.push(old.currency);
   const currency=add(t('Währung','Currency'),sel(currencies.map(x=>[x,x])));currency.value=old?.currency||'EUR';
   const priceType=add(t('Tarifart','Rate type'),sel([['unknown',t('Nicht angegeben','Not specified')],['regular',t('Reguläres Greenfee','Regular green fee')],['discount',t('Rabatt / Mitglied / Sondertarif','Discount / member / special rate')],['complimentary',t('Einladung / kostenlos','Complimentary')]]));priceType.value=old?.priceType||'unknown';
   const paid=add(t('Tatsächlich bezahlt (optional)','Actually paid (optional)'),input('number',old?.paid,{min:0,max:1000000,step:'0.01'}));
   const worth=add(t('Was wäre Dir diese Runde wert? (optional)','What was this round worth to you? (optional)'),input('number',old?.worth,{min:0,max:1000000,step:'0.01'}));
   const note=add(t('Notiz (optional)','Note (optional)'),n('textarea',null,{maxlength:1000,rows:3}));note.value=old?.note||'';
   const preview=n('div',null,{class:'fw-card','aria-live':'polite'}),status=n('p',null,{role:'status'});f.append(preview,status);
   const numeric=e=>e.value===''?null:Number(e.value);
   function refresh(){preview.replaceChildren();const a=scores.map(s=>s.value===''?null:Number(s.value));const m=calculate({scores:a,paid:numeric(paid),worth:numeric(worth)});if(!m){preview.append(n('p',t('Alle 10 Kriterien bewerten, um die Indizes zu sehen.','Rate all 10 criteria to see the indices.')));return;}for(const k of Object.keys(labels))preview.append(n('p',label(k)+': '+fmt(m[k])));}
   const rules=n('details');rules.append(n('summary',t('Berechnung (vorläufig, Version 1)','Calculation (provisional, version 1)')),n('p',t('Qualität und Erlebnis: gewichtete Mittelwerte (0–100). Fairway Value = Gegenwert ÷ Preis × 100. Gesamt = 40 % Qualität + 40 % Erlebnis + 20 % Preis-Leistung. Für den Gesamtwert wird der Value Index halbiert und bei 100 gedeckelt; 100 Value bedeutet 50 Preis-Leistungs-Punkte. Fehlt ein positiver Preis oder Gegenwert, bleibt die Gesamtwertung offen.','Quality and experience: weighted averages (0–100). Fairway Value = worth ÷ price × 100. Overall = 40% quality + 40% experience + 20% value. For overall, halve the value index and cap at 100; value 100 yields 50 value points. Without a positive price and stated worth, overall remains unrated.')));f.append(rules);
   f.append(n('button',t('Bewertung speichern','Save rating'),{type:'submit'}),btn(t('Zurück','Back'),()=>{if(canClose())list();}));
   f.addEventListener('input',()=>{dirty=true;refresh();});f.addEventListener('change',()=>{dirty=true;refresh();});refresh();
   f.onsubmit=e=>{e.preventDefault();
    const current=context();if(current.owner!==owner){status.textContent=t('Profil gewechselt. Bitte erneut öffnen.','Profile changed. Reopen the rating.');return;}
    const selected=picker.value===''?null:(fieldMode==='round'?choices[Number(picker.value)]:ctx.places[Number(picker.value)]);
    const p=old?old:fieldMode==='round'?selected?.place:selected;
    if(!p||scores.some(s=>s.value==='')){status.textContent=t('Bitte Platz / Runde und alle Kriterien auswählen.','Choose a course / round and every criterion.');return;}
    if(!old&&fieldMode==='round'&&!current.rounds.some(x=>x.ref===selected.ref)){status.textContent=t('Scorekarte wurde geändert. Bitte erneut öffnen.','Scorecard changed. Reopen the rating.');return;}
    const time=new Date().toISOString(),r={id:old?.id||crypto.randomUUID(),courseKey:p.courseKey,name:p.name,country:p.country||'',date:historicalDate?historicalDate.value.trim():old?.date||selected.date,source:fieldMode,roundRef:fieldMode==='round'?(old?.roundRef||selected.ref):'',holes:holes?holes.value:old?.holes||selected.holes,scores:scores.map(s=>Number(s.value)),currency:currency.value,paid:numeric(paid),worth:numeric(worth),priceType:priceType.value,note:note.value.trim(),version:1,created:old?.created||time,updated:time};
    if(!valid(r)||(r.priceType==='complimentary'&&r.paid!==null&&r.paid!==0)){status.textContent=t('Bitte Datum und Beträge prüfen. Eine Freirunde kostet 0.','Check the date and amounts. Complimentary rounds cost 0.');return;}
    const next=[...current.rows.filter(x=>x.id!==r.id),r];if(!validate(next)||!root.GolfPersonal.save('fairway',next,owner)){status.textContent=t('Speichern fehlgeschlagen. Vorhandene Daten wurden nicht geändert.','Save failed. Existing data was not changed.');return;}list();
   };
  }
  if(preferred)form(null,preferred,false);else list();
  return {canClose};
 });
}
function offer(archived){
 const picked=[archived,...(archived?.guests||[])].find(r=>r?.ownerId===data.profile?.id&&r?.ownerId);
 if(!picked||!root.GolfPersonal)return;
 const ctx=context(),match=ctx.rounds.find(x=>x.r===picked);if(!match||ctx.rows.some(r=>r.roundRef===match.ref))return;
 const host=document.getElementById('history');if(!host)return;
 const banner=n('section',null,{class:'fw-offer'});
 banner.append(n('p',t('Wie hat Dir der Golfplatz gefallen? Eine freiwillige Bewertung bleibt lokal.','How did you like the course? An optional rating stays local.')));
 const b=btn(t('Golfplatz bewerten','Rate course'),()=>{open(b,picked);},'');banner.append(b,btn(t('Jetzt nicht','Not now'),()=>banner.remove()));host.prepend(banner);
}
root.GolfFairway={...core,open,offer};
})(globalThis);
