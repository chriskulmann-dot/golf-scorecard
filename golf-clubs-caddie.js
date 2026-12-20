(function(root) {
  'use strict';
  const E=(tag,s)=>{const e=document.createElement(tag);if(s!=null)e.textContent=s;return e;};
  const T=(de,en)=>document.documentElement.lang==='en'?en:de;
  function create({simulated,unit,currentOwner}) {
    const API=root.GolfPersonalClubs, opts=root.GolfbagClubConfig;
    const read=()=>opts?.getState?.()||{};
    const owner=read().ownerId;
    const host=E('div');host.className='gpc-caddie';host.hidden=!owner||!API;
    const log=E('div');
    const pickLabel=E('label',T('Schläger zum gemessenen Schlag','Club used for measured shot'));
    const pick=E('select');pickLabel.append(pick);
    const button=E('button',T('Schlag zum Schläger speichern','Save shot to club'));button.type='button';
    const status=E('p');status.setAttribute('role','status');
    log.append(pickLabel,button,status);
    const advice=E('details');
    advice.append(E('summary',T('Schlägerempfehlung (optional)','Club suggestion (optional)')));
    const text=E('p');advice.append(text);host.append(log,advice);
    let result=null,sample=null,saved=false,optionsKey='',target=null;
    const isActive=()=>owner&&currentOwner()===owner&&!simulated();
    const clubName=c=>[c.brand,c.model].filter(Boolean).join(' ');
    function paint() {
      host.hidden=!isActive()||!API;
      if(host.hidden)return;
      const clubs=read().clubs;
      if(!API.validateClubs(clubs)){host.hidden=true;return;}
      advice.hidden=!clubs.length;
      const k=JSON.stringify(clubs.map(c=>[c.id,clubName(c)]));
      if(k!==optionsKey) {
        const selected=pick.value;
        const no=E('option',T('Schläger wählen','Select club'));no.value='';
        pick.replaceChildren(no,...clubs.map(c=>{const o=E('option',clubName(c));o.value=c.id;return o;}));
        if(clubs.some(c=>c.id===selected))pick.value=selected;
        optionsKey=k;
      }
      log.hidden=!result||!clubs.length;
      pickLabel.hidden=button.hidden=!sample||saved;
      button.disabled=!pick.value||saved;
      if(result&&!sample)status.textContent=T('Die Strecke ist zu kurz oder das GPS zu ungenau, um diesen Schlag zu speichern.','The distance is too short or the GPS is too imprecise to save this shot.');
      if(advice.open&&!advice.hidden) {
        const suggestion=API.recommendation(clubs,target);
        const u=unit();
        text.textContent=suggestion?
          clubName(suggestion.club)+' · '+T('typisch ca. ','typically about ')+Math.round(suggestion.typical/(u==='yd'?.9144:1))+' '+u+
          ' · '+suggestion.samples+' '+T('GPS-Schläge. Nur Richtwert für Gesamtdistanz, kein Carry. Wind und Höhenunterschied nicht berücksichtigt.','GPS shots. Total-distance estimate only, not carry. Wind and elevation are not accounted for.'):
          T('Noch keine zuverlässige Empfehlung für diese Distanz. Benötigt einen aktuellen Standort, eine kartierte Grünmitte und mindestens 5 ausreichend genaue GPS-Schläge je empfohlenem Schläger.','No reliable suggestion for this distance. Requires a current position, a mapped green center and at least 5 sufficiently accurate GPS shots with the suggested club.');
      }
    }
    advice.ontoggle=paint;
    pick.onchange=paint;
    button.onclick=()=>{
      if(!isActive()||!sample||saved||!pick.value)return;
      const next=API.addShot(read().clubs,pick.value,sample);
      if(!next||opts.saveClubs(next,owner)!==true){
        status.textContent=T('Nicht gespeichert. Prüfe Schläger und Speicherplatz.','Not saved. Check your club and available storage.');return;
      }
      saved=true;
      status.textContent=T('Schlag gespeichert.','Shot saved.');
      paint();
    };
    return {host,paint(nextResult,nextTarget) {
      if(result!==nextResult) {
        result=nextResult;
        sample=result&&API?API.gpsShot(result):null;
        saved=false;pick.value='';status.textContent='';
      }
      target=Number.isFinite(nextTarget)?nextTarget:null;
      paint();
    }};
  }
  root.GolfbagClubsCaddie={create};
})(globalThis);
