/* Responsive photo frames. Only the presentation is changed, not the saved photo. */
(() => {
  const tr=(de,en)=>document.documentElement.lang==='en'?en:de;
  const avatar=document.querySelector('header img');
  const cover=document.querySelector('#home .hero-image-button');
  if(!avatar||!cover)return;
  const configs={
    avatar:{width:[36,82,54,'px'],height:[36,90,54,'px'],target:avatar.parentElement,photo:avatar},
    cover:{width:[55,100,100,'%'],height:[96,320,160,'px'],target:cover,photo:cover.querySelector('img')}
  };
  const dimensions=['width','height'];
  const panDefaults={x:50,y:50,zoom:100};
  const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
  const readPan=(saved)=>Object.fromEntries(Object.entries(panDefaults).map(([key,fallback])=>[
    key,Number.isFinite(saved?.[key])?clamp(saved[key],key==='zoom'?100:0,key==='zoom'?200:100):fallback
  ]));
  const paintPan=(el,{x,y,zoom})=>{
    el.style.setProperty('--golf-photo-position',x+'% '+y+'%');
    el.style.setProperty('--golf-photo-zoom',zoom/100);
  };
  const make=(tag,text)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;return el;};
  const own=(x,k)=>Object.prototype.hasOwnProperty.call(x,k);
  function value(kind,axis,v,fallback){
    const [min,max]=configs[kind][axis];
    return Number.isFinite(v)?Math.max(min,Math.min(max,Math.round(v))):fallback;
  }
  function apply(kind){
    const {target}=configs[kind];
    const saved=data.imageFrames?.[kind];
    if(kind==='avatar')target.toggleAttribute('data-avatar-photo',typeof data.avatarPhoto==='string'&&/^data:image\/(jpeg|png|webp);base64,/.test(data.avatarPhoto));
    paintPan(target,readPan(saved));
    target.toggleAttribute('data-custom-image-frame',dimensions.some(k=>Number.isFinite(saved?.[k])));
    for(const axis of dimensions){
      const n=value(kind,axis,saved?.[axis],null);
      const key='--golf-frame-'+axis;
      if(n===null)target.style.removeProperty(key);
      else target.style.setProperty(key,n+configs[kind][axis][3]);
    }
  }
  const originalAvatar=window.renderAvatar;
  window.renderAvatar=function(){ originalAvatar();apply('avatar'); };
  const originalCover=window.renderHeroPhoto;
  window.renderHeroPhoto=function(){ originalCover();apply('cover'); };
  const avatarHost=configs.avatar.target;
  avatarHost.classList.add('golf-avatar-frame');
  const mask=make('span');mask.className='golf-avatar-mask';
  avatar.before(mask);mask.append(avatar);
  apply('avatar');apply('cover');

  const dialog=make('dialog');
  dialog.id='golfImageFrameDialog';
  dialog.className='golf-info-dialog golf-image-frame-dialog';
  dialog.setAttribute('aria-labelledby','golfImageFrameTitle');
  document.body.append(dialog);
  function button(label,fn,secondary=false){
    const b=make('button',label);b.type='button';if(secondary)b.className='secondary';
    let finger=null,tapTimer=null;
    // Handle a clean touch tap even if the browser suppresses the compatibility
    // click after dragging the preview. Do not activate on a scroll or swipe.
    b.onpointerdown=e=>{
      if(e.pointerType==='touch'&&e.isPrimary)finger={id:e.pointerId,x:e.clientX,y:e.clientY};
    };
    b.onpointercancel=()=>{finger=null;};
    b.onpointerup=e=>{
      if(e.pointerId!==finger?.id)return;
      const {x,y}=finger;finger=null;
      const box=b.getBoundingClientRect();
      if(Math.hypot(e.clientX-x,e.clientY-y)>9||
        e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)return;
      clearTimeout(tapTimer);
      // Let the native click win. Closing a dialog on pointerup can otherwise
      // send the subsequent compatibility click to a control underneath it.
      tapTimer=setTimeout(()=>{if(b.isConnected&&dialog.open)fn();},375);
    };
    b.onclick=()=>{
      clearTimeout(tapTimer);
      fn();
    };
    return b;
  }
  function heading(title){
    const h=make('h2',title);h.id='golfImageFrameTitle';return h;
  }
  function show(opener){
    if(!dialog.open){
      dialog.addEventListener('close',()=>opener?.focus(),{once:true});
      dialog.showModal();
    }
  }
  function edit(kind,opener){
    const {target,photo}=configs[kind],isCover=kind==='cover';
    const saved=data.imageFrames?.[kind];
    const fallback={width:configs[kind].width[2],height:configs[kind].height[2]};
    const coverWidth=cover.parentElement.clientWidth||320;
    if(isCover&&!target.hasAttribute('data-custom-image-frame')){
      fallback.height=value(kind,'height',target.offsetHeight,fallback.height);
    }
    const current=Object.fromEntries(dimensions.map(k=>[k,value(kind,k,saved?.[k],fallback[k])]));
    const pan=readPan(saved);
    let customSize=dimensions.some(k=>Number.isFinite(saved?.[k]));
    const hasPhoto=isCover?!photo.hidden:target.hasAttribute('data-avatar-photo');
    const title=heading(isCover?tr('Titelbild anpassen','Adjust cover image'):tr('Profilbild anpassen','Adjust profile picture'));
    const hint=make('p',hasPhoto
      ?tr('Zieh das Bild in der Vorschau. Mit Zoom bekommst du mehr Platz zum Verschieben.','Drag the photo in the preview. Zoom in for more room to move it.')
      :tr('Wähle ein eigenes Foto, um den Ausschnitt zu verschieben.','Choose your own photo to move the crop.'));
    const stage=make('div');stage.className='golf-frame-preview';
    const viewport=make('div');viewport.className='golf-frame-viewport';
    const preview=make('img');preview.alt=tr('Vorschau','Preview');preview.draggable=false;
    if(photo.hidden){
      const svg=target.querySelector('svg');
      preview.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg));
    }else preview.src=photo.src;
    if(!isCover&&hasPhoto)viewport.classList.add('golf-frame-preview-avatar');
    if(!isCover&&!hasPhoto)viewport.classList.add('golf-frame-preview-logo');
    viewport.append(preview);stage.append(viewport);
    if(hasPhoto){
      viewport.tabIndex=0;
      viewport.setAttribute('role','group');
      viewport.setAttribute('aria-label',tr('Bildausschnitt mit den Pfeiltasten verschieben','Move the photo crop with the arrow keys'));
      const overflow=()=>{
        const w=viewport.clientWidth,h=viewport.clientHeight;
        const iw=preview.naturalWidth,ih=preview.naturalHeight;
        if(!iw||!ih||!w||!h)return [0,0];
        const scale=Math.max(w/iw,h/ih)*pan.zoom/100;
        return [Math.max(0,iw*scale-w),Math.max(0,ih*scale-h)];
      };
      const move=(baseX,baseY,dx,dy,empty)=>({
        x:empty[0]>.5?clamp(baseX-dx*100/empty[0],0,100):baseX,
        y:empty[1]>.5?clamp(baseY-dy*100/empty[1],0,100):baseY
      });
      let drag=null;
      viewport.onpointerdown=e=>{
        if(drag||!e.isPrimary||e.button!==0)return;
        const empty=overflow();
        if(empty.every(n=>n<=.5))return;
        drag={id:e.pointerId,clientX:e.clientX,clientY:e.clientY,x:pan.x,y:pan.y,empty};
        viewport.setPointerCapture(e.pointerId);
      };
      viewport.onpointermove=e=>{
        if(drag?.id!==e.pointerId)return;
        Object.assign(pan,move(drag.x,drag.y,e.clientX-drag.clientX,e.clientY-drag.clientY,drag.empty));
        paintPan(viewport,pan);
      };
      viewport.onlostpointercapture=()=>{drag=null;};
      viewport.onpointercancel=()=>{drag=null;};
      viewport.onkeydown=e=>{
        const step={ArrowLeft:[-6,0],ArrowRight:[6,0],ArrowUp:[0,-6],ArrowDown:[0,6]}[e.key];
        if(!step)return;
        e.preventDefault();
        Object.assign(pan,move(pan.x,pan.y,...step,overflow()));
        paintPan(viewport,pan);
      };
    }
    const controls={};
    const update=()=>{
      for(const k of dimensions){
        controls[k].input.value=current[k];
        controls[k].readout.textContent=current[k]+' '+configs[kind][k][3];
        controls[k].input.setAttribute('aria-valuetext',controls[k].readout.textContent);
      }
      if(controls.zoom){
        controls.zoom.input.value=pan.zoom;
        controls.zoom.readout.textContent=pan.zoom+' %';
        controls.zoom.input.setAttribute('aria-valuetext',controls.zoom.readout.textContent);
      }
      viewport.style.width=isCover?current.width+'%':current.width+'px';
      viewport.style.height=isCover?'auto':current.height+'px';
      viewport.style.aspectRatio=isCover?(coverWidth*current.width/100)+' / '+current.height:'auto';
      paintPan(viewport,pan);
    };
    dialog.replaceChildren(title,hint,stage);
    for(const axis of hasPhoto?[...dimensions,'zoom']:dimensions){
      const label=make('label');
      const caption=make('span',axis==='zoom'?tr('Zoom','Zoom'):axis==='width'?tr('Breite','Width'):tr('Höhe','Height'));
      const readout=make('output');
      readout.setAttribute('aria-hidden','true');
      const input=make('input');
      const [min,max]=axis==='zoom'?[100,200]:configs[kind][axis];
      input.type='range';input.min=min;input.max=max;input.step=1;
      input.setAttribute('aria-label',caption.textContent);
      input.oninput=()=>{if(axis==='zoom')pan.zoom=Number(input.value);else{customSize=true;current[axis]=Number(input.value);}update();};
      label.append(caption,readout,input);dialog.append(label);
      controls[axis]={input,readout};
    }
    const save=button(tr('Speichern','Save'),()=>{
      const frames={...data.imageFrames};
      const settings=customSize?{...current}:{};
      if(hasPhoto&&Object.keys(pan).some(key=>Math.abs(pan[key]-panDefaults[key])>=.005)){
        Object.assign(settings,{x:Math.round(pan.x*100)/100,y:Math.round(pan.y*100)/100,zoom:pan.zoom});
      }
      if(Object.keys(settings).length)frames[kind]=settings;else delete frames[kind];
      const next={...data};
      if(Object.keys(frames).length)next.imageFrames=frames;
      else if(own(next,'imageFrames'))delete next.imageFrames;
      try{
        localStorage.setItem('golfExperience1',JSON.stringify(next));
        data=next;apply(kind);dialog.close();
      }catch{alert(tr('Änderungen konnten nicht gespeichert werden.','Could not save changes.'));}
    });
    const reset=button(tr('Standardgröße','Default size'),()=>{
      customSize=false;Object.assign(current,fallback);
      if(isCover){
        target.removeAttribute('data-custom-image-frame');
        current.height=value(kind,'height',target.offsetHeight,fallback.height);
        apply(kind);
      }
      update();
    },true);
    dialog.append(save,reset);
    if(hasPhoto)dialog.append(button(tr('Ausschnitt zentrieren','Center crop'),()=>{Object.assign(pan,panDefaults);update();},true));
    dialog.append(button(tr('Abbrechen','Cancel'),()=>dialog.close(),true));
    update();show(opener);
  }
  cover.onclick=()=>{
    dialog.replaceChildren(
      heading(tr('Titelbild bearbeiten','Edit cover image')),
      button(tr('Foto auswählen','Choose photo'),()=>{dialog.close();document.getElementById('heroFile').click();}),
      button(tr('Größe & Ausschnitt einstellen','Adjust size & crop'),()=>edit('cover',cover),true),
      button(tr('Abbrechen','Cancel'),()=>dialog.close(),true)
    );
    show(cover);
  };
  const relabel=()=>{
    const title=tr('Titelbild bearbeiten','Edit cover image');
    cover.setAttribute('aria-label',title);
    const label=cover.querySelector('.hero-edit-label');
    if(label.textContent!=='📷 '+title)label.textContent='📷 '+title;
  };
  relabel();
  new MutationObserver(relabel).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  globalThis.GolfImageFrames=Object.freeze({edit});
})();
