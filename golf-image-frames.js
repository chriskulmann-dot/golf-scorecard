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
  const make=(tag,text)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;return el;};
  const own=(x,k)=>Object.prototype.hasOwnProperty.call(x,k);
  function value(kind,axis,v,fallback){
    const [min,max]=configs[kind][axis];
    return Number.isFinite(v)?Math.max(min,Math.min(max,Math.round(v))):fallback;
  }
  function apply(kind){
    const {target}=configs[kind];
    const saved=data.imageFrames?.[kind];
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
  avatar.parentElement.classList.add('golf-avatar-frame');
  apply('avatar');apply('cover');

  const dialog=make('dialog');
  dialog.id='golfImageFrameDialog';
  dialog.className='golf-info-dialog golf-image-frame-dialog';
  dialog.setAttribute('aria-labelledby','golfImageFrameTitle');
  document.body.append(dialog);
  function button(label,fn,secondary=false){
    const b=make('button',label);b.type='button';if(secondary)b.className='secondary';b.onclick=fn;return b;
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
    let useDefault=false;
    const title=heading(isCover?tr('Größe des Titelbilds','Cover image size'):tr('Größe des Profilbilds','Profile picture size'));
    const hint=make('p',tr('Du änderst den Rahmen. Das Foto wird zugeschnitten, nicht verzerrt.','Resize the frame. The photo is cropped, not stretched.'));
    const stage=make('div');stage.className='golf-frame-preview';
    const preview=make('img');preview.alt=tr('Vorschau','Preview');
    if(photo.hidden){
      const svg=target.querySelector('svg');
      preview.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg));
    }else preview.src=photo.src;
    if(!isCover&&data.avatarPhoto)preview.className='golf-frame-preview-avatar';
    stage.append(preview);
    const controls={};
    const update=()=>{
      for(const k of dimensions){
        controls[k].input.value=current[k];
        controls[k].readout.textContent=current[k]+' '+configs[kind][k][3];
        controls[k].input.setAttribute('aria-valuetext',controls[k].readout.textContent);
      }
      preview.style.width=isCover?current.width+'%':current.width+'px';
      preview.style.height=isCover?'auto':current.height+'px';
      preview.style.aspectRatio=isCover?(coverWidth*current.width/100)+' / '+current.height:'auto';
    };
    dialog.replaceChildren(title,hint,stage);
    for(const axis of dimensions){
      const label=make('label');
      const caption=make('span',axis==='width'?tr('Breite','Width'):tr('Höhe','Height'));
      const readout=make('output');
      readout.setAttribute('aria-hidden','true');
      const input=make('input');
      const [min,max]=configs[kind][axis];
      input.type='range';input.min=min;input.max=max;input.step=1;
      input.setAttribute('aria-label',caption.textContent);
      input.oninput=()=>{useDefault=false;current[axis]=Number(input.value);update();};
      label.append(caption,readout,input);dialog.append(label);
      controls[axis]={input,readout};
    }
    const save=button(tr('Größe speichern','Save size'),()=>{
      const frames={...data.imageFrames};
      if(useDefault)delete frames[kind];else frames[kind]={...current};
      const next={...data};
      if(Object.keys(frames).length)next.imageFrames=frames;
      else if(own(next,'imageFrames'))delete next.imageFrames;
      try{
        localStorage.setItem('golfExperience1',JSON.stringify(next));
        data=next;apply(kind);dialog.close();
      }catch{alert(tr('Größe konnte nicht gespeichert werden.','Could not save image size.'));}
    });
    const reset=button(tr('Standardgröße','Default size'),()=>{
      useDefault=true;Object.assign(current,fallback);
      if(isCover){
        target.removeAttribute('data-custom-image-frame');
        current.height=value(kind,'height',target.offsetHeight,fallback.height);
        apply(kind);
      }
      update();
    },true);
    dialog.append(save,reset,button(tr('Abbrechen','Cancel'),()=>dialog.close(),true));
    update();show(opener);
  }
  cover.onclick=()=>{
    dialog.replaceChildren(
      heading(tr('Titelbild bearbeiten','Edit cover image')),
      button(tr('Foto auswählen','Choose photo'),()=>{dialog.close();document.getElementById('heroFile').click();}),
      button(tr('Höhe & Breite einstellen','Adjust height & width'),()=>edit('cover',cover),true),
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
