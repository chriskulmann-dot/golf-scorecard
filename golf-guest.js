/* Guest-first labels and shortcuts. Business logic and stored data stay in their existing modules. */
(()=>{
 'use strict';
 const by=id=>document.getElementById(id), en=()=>document.documentElement.lang==='en';
 const t=(de,english)=>en()?english:de;
 const text=(el,de,eng)=>{if(el&&el.textContent!==t(de,eng))el.textContent=t(de,eng);};
 const settings=by('settingsTiles'),home=by('homePlay')?.closest('.home-grid');
 if(!settings||!home)return;
 document.documentElement.classList.add('golf-guest-ui');
 function make(tag,id,cls){const n=document.createElement(tag);if(id)n.id=id;if(cls)n.className=cls;return n;}
 function action(id,fn,cls=''){const n=make('button',id,cls);n.type='button';n.onclick=fn;return n;}
 const rounds=action('homeRounds',()=>show('archive'),'guest-archive');
 const archiveIcon=make('span');archiveIcon.setAttribute('aria-hidden','true');
 archiveIcon.textContent='📋';
 const archiveTitle=make('b'),archiveHint=make('small');
 rounds.append(archiveIcon,archiveTitle,archiveHint);
 by('homeGolfWorld')?.after(rounds);
 const board=by('stats'),jump=make('div','guestStatNav','guest-stat-nav');
 if(board&&by('statBody'))by('statBody').before(jump);
 const categories=[
  ['world','Plätze & Reisen','Courses & travel'],['performance','Spielstatistik','Playing statistics'],
  ['achievements','Erfolge & Ziele','Achievements & goals'],['tools','Ausrüstung & Notizen','Gear & notes']
 ];
 const menu=[
  [10,'Profil & Golfplätze','Profile & courses',['profile','friends','courses']],
  [20,'Runden & Handicap importieren','Import rounds & handicap',['dgv','garmin','excel']],
  [30,'Daten & Sicherheit','Data & privacy',['backup']],
  [40,'App & Hilfe','App & help',['language','install','help','sun','demo','shot']]
 ];
 const headings=new Map();
 const shot=make('div','guestShotSettings');shot.dataset.guestSettings='shot';settings.append(shot);
 if(by('golfShotPreference'))shot.append(by('golfShotPreference'));
 for(const [id,key] of [['golfGuestDemoOpen','demo'],['golfSunlightToggle','sun']]){const b=by(id);if(b){b.dataset.guestSettings=key;settings.append(b);}}
 function arrangeSettings(){
  for(const [order,de,eng,items] of menu){
   const tiles=items.map(k=>settings.querySelector(':scope > [data-guest-settings="'+k+'"]')).filter(Boolean);
   if(!tiles.length)continue;
   let h=headings.get(order);
   if(!h){h=make('h3',null,'guest-setting-heading');h.style.order=order;settings.append(h);headings.set(order,h);}
   text(h,de,eng);
   const first=tiles[0];
   if(h.nextElementSibling!==first)settings.insertBefore(h,first);
   for(const [i,b] of tiles.entries()){
    b.style.order=order+i+1;
    // Keep screen-reader focus order aligned with the visual groups.
    const prior=i===0?h:tiles[i-1];
    if(prior.nextElementSibling!==b)prior.after(b);
   }
   if(order===10&&settings.firstChild!==h)settings.prepend(h);
   const pos=menu.findIndex(x=>x[0]===order);
   if(pos>0){
    const earlier=menu.slice(0,pos).reverse().map(x=>x[3].map(k=>settings.querySelector('[data-guest-settings="'+k+'"]')).filter(Boolean).at(-1)).find(Boolean);
    if(earlier&&earlier.nextElementSibling!==h)earlier.after(h,...tiles);
   }
  }
 }
 const navLabels={home:['Start','Home'],round:['Spielen','Play'],courses:['Plätze','Courses'],profile:['Profil','Profile'],settings:['Mehr','More']};
 function syncNav(){
  for(const [id,label] of Object.entries(navLabels)){
   const b=document.querySelector('nav [data-page="'+id+'"]');
   if(!b)continue;
   for(const n of [...b.childNodes])if(n.nodeType===Node.TEXT_NODE)n.remove();
   let s=b.querySelector('.guest-tab-name');
   if(!s){s=make('span',null,'guest-tab-name');b.append(s);}
   text(s,label[0],label[1]);
   if(id==='settings')b.setAttribute('aria-label',t('Mehr: Einstellungen und Hilfe','More: settings and help'));
  }
 }
 function sync(){
  syncNav();arrangeSettings();
  text(archiveTitle,'Meine Runden','My rounds');
  text(archiveHint,'Scorekarten ansehen','Browse scorecards');
  text(by('homePlay'),data.round?'Runde fortsetzen':'Runde starten',data.round?'Resume round':'Start a round');
  text(by('homePlayHint'),data.round?'Zur aktuellen Scorekarte':'Solo oder mit Mitspielern',data.round?'Back to your scorecard':'Solo or with other players');
  text(by('homeGolfWorld')?.querySelector('small'),'Statistik, Plätze & Reisen','Stats, courses & travel');
  text(by('finishRound'),'Runde speichern','Save round');
  text(by('csFind'),'Plätze suchen','Find courses');
  text(by('csManage'),'Plätze verwalten','Manage courses');
  text(by('csMine'),'Gespeicherte Plätze','Saved courses');
  text(by('csWorld'),'Offline-Katalog','Offline catalog');
  text(settings.querySelector('[data-guest-settings=dgv] > span'),'DGV-Handicap importieren','Import DGV handicap');
  text(settings.querySelector('[data-guest-settings=garmin] > span'),'Garmin-Runden','Garmin rounds');
  text(settings.querySelector('[data-guest-settings=excel] > span'),'Excel-Daten','Excel data');
  jump.setAttribute('role','group');jump.setAttribute('aria-label',t('In meiner Golfwelt','In my golf world'));
  jump.replaceChildren(...categories.map(([id,de,eng])=>{
   const b=action(null,()=>{
    const section=by('stats-'+id);
    section?.scrollIntoView({block:'start'});
    const h=section?.querySelector('h3');if(h){h.tabIndex=-1;h.focus({preventScroll:true});}
   });
   text(b,de,eng);return b;
  }));
 }
 function localizeScoreColumns(){
  const words={shots:['Schläge','Strokes'],gross:['Brutto','Gross'],net:['Netto','Net']};
  for(const h of document.querySelectorAll('[data-guest-col]')){
   const pair=words[h.dataset.guestCol];
   if(pair)text(h,...pair);
   if(h.dataset.guestCol==='gross')h.setAttribute('aria-label',t('Bruttopunkte','Gross points'));
   if(h.dataset.guestCol==='net')h.setAttribute('aria-label',t('Nettopunkte','Net points'));
  }
 }
 const observer=new MutationObserver(localizeScoreColumns);
 for(const id of ['roundBody','archiveViewBody','archiveEditBody'])if(by(id))observer.observe(by(id),{childList:true,subtree:true});
 new MutationObserver(localizeScoreColumns).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 localizeScoreColumns();
 sync();
 window.addEventListener('DOMContentLoaded',sync,{once:true});
 new MutationObserver(sync).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
})();
