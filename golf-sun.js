(() => {
  const key='golfSunlight1';
  const root=document.documentElement;
  const read=()=>{try{return localStorage.getItem(key)==='1'}catch{return false}};
  const set=enabled=>root.classList.toggle('golf-sunlight',enabled);
  set(read());
  function mount(){
    const settings=document.getElementById('settings');
    const toggle=document.createElement('button');
    toggle.type='button'; toggle.id='golfSunlightToggle';
    const sync=()=>{
      const en=root.lang==='en',on=root.classList.contains('golf-sunlight');
      toggle.textContent=en?(on?'☀ Sunlight mode: on':'☀ Sunlight mode: off'):(on?'☀ Sonnenlicht-Modus: an':'☀ Sonnenlicht-Modus: aus');
      toggle.setAttribute('aria-pressed',String(on));
    };
    toggle.onclick=()=>{
      const on=!root.classList.contains('golf-sunlight');
      try{localStorage.setItem(key,on?'1':'0')}catch{}
      set(on);sync();
    };
    settings.querySelector('h2').after(toggle);
    new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['lang']});
    sync();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
