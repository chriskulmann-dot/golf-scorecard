(function(){
 'use strict';
 const by=id=>document.getElementById(id),page=by('courses');
 if(!page||!by('csFind'))return;
 const find=by('csFind'),manage=by('csManage'),search=by('csSearchPanel'),manager=by('csManagePanel');
 const mine=by('csMine'),world=by('csWorld'),local=by('csLocal'),catalog=by('opengcCatalog');
 const localQuery=by('apiGolfQuery'),globalQuery=by('ogcQuery'), editor=by('csEditor');
 const edit=by('csEdit'),add=by('csNew'),tools=by('csToolActions');
 const en=()=>document.documentElement.lang==='en';
 let scope='mine', timer;
 function on(b,active){b.setAttribute('aria-pressed',String(active));}
 function view(editing){
   search.hidden=editing;manager.hidden=!editing;
   on(find,!editing);on(manage,editing);
 }
 function source(value){
   clearTimeout(timer);
   const prev=scope;
   const next=value==='world';
   const old=prev==='world'?globalQuery:localQuery,input=next?globalQuery:localQuery;
   input.value=old.value;
   scope=value;
   on(mine,!next);on(world,next);
   local.hidden=next;
   catalog.hidden=!next;catalog.open=next;
   if(prev!==scope){
    if(next)input.dispatchEvent(new Event('input',{bubbles:true}));
    else if(input.value.trim())by('localGolfSearch').click();
    else [by('apiGolfStatus'),by('apiGolfResults'),by('apiGolfTees')].forEach(n=>n.replaceChildren());
   }
 }
 function openEditor(fresh){
   view(true);editor.hidden=false;
   if(fresh){
    by('editClub').value='';
    if(typeof chooseEditClub==='function')chooseEditClub();
   }
 }
 edit.onclick=()=>{openEditor(false);by('editClub').focus({preventScroll:true});editor.scrollIntoView({block:'start'});};
 add.onclick=()=>{openEditor(true);by('cn').focus({preventScroll:true});editor.scrollIntoView({block:'start'});};
 find.onclick=()=>view(false);manage.onclick=()=>view(true);
 mine.onclick=()=>source('mine');world.onclick=()=>source('world');
 localQuery.addEventListener('input',()=>{
   clearTimeout(timer);
   timer=setTimeout(()=>{if(scope==='mine'&&!search.hidden)by('localGolfSearch').click();},130);
 });
 localQuery.addEventListener('keydown',e=>{
   if(e.key!=='Enter')return;
   e.preventDefault();clearTimeout(timer);by('localGolfSearch').click();
 });
 function placeTools(){
   for(const id of ['gpm-entry','gpm-missing-entry','gpsManagement']){
     const node=by(id);
     if(node&&node.parentElement!==tools)tools.append(node);
   }
 }
 placeTools();
 const obs=new MutationObserver(placeTools);obs.observe(page,{childList:true});
 function localize(){
   for(const n of page.querySelectorAll('[data-cs-de]'))n.textContent=en()?n.dataset.csEn:n.dataset.csDe;
   localQuery.placeholder=en()?'e.g. La Estancia':'z. B. La Estancia';
   for(const [sel,de,eng] of [['.cs-primary','Ansicht','View'],['.cs-segment:not(.cs-primary)','Suchbereich','Search scope']]){
     page.querySelector(sel)?.setAttribute('aria-label',en()?eng:de);
   }
 }
 let english=en();localize();
 new MutationObserver(()=>{if(english!==en()){english=en();localize();if(scope==='mine'&&by('apiGolfResults').hasChildNodes())by('localGolfSearch').click();}}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 window.GolfCourseSearchLayout={openEditor,showManage:()=>view(true),showWorld:()=>{view(false);source('world');}};
})();
