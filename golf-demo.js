/* Separate browser-local namespace. The demo never reads or writes live profile keys. */
(() => {
  const url = new URL(location.href);
  const active = url.searchParams.get('golfbag-mode') === 'demo';
  const prefix = 'golfbag-rheini-demo-v1:';
  const native = window.localStorage;
  const memory = new Map();
  const store = Object.freeze({
    getItem(key) { try { return native.getItem(prefix + key); } catch { return memory.get(key) ?? null; } },
    setItem(key, value) { try { native.setItem(prefix + key,String(value)); } catch { memory.set(key,String(value)); } },
    removeItem(key) { try { native.removeItem(prefix + key); } catch { memory.delete(key); } }
  });
  function setMode(demo) {
    const next = new URL(location.href);
    next.searchParams.delete('dgv-file');
    if (demo) {
      next.searchParams.set('golfbag-mode','demo');
      try { store.setItem('golfLanguage1', document.documentElement.lang === 'en' ? 'en' : 'de'); } catch {}
    } else { next.searchParams.delete('golfbag-mode'); }
    location.assign(next.href);
  }
  function seed(courses) {
    const old = store.getItem('golfExperience1');
    if (old) return old;
    const snapshot = globalThis.GolfDemoSeed?.create(courses);
    if (!snapshot?.profile?.id) return null;
    const value = JSON.stringify(snapshot);
    store.setItem('golfExperience1',value);
    return value;
  }
  function mount() {
    const en = document.documentElement.lang === 'en';
    const tr = (de,eng) => en ? eng : de;
    const create = (tag, title) => { const n = document.createElement(tag); n.textContent = title; return n; };
    const settings = document.getElementById('settings');
    const welcome = document.getElementById('golfWelcome');
    const enter = create('button',tr('Golfbag entdecken – Demo-Modus','Explore Golfbag – demo mode'));
    enter.type = 'button';enter.id='golfGuestDemoOpen';
    enter.onclick = () => setMode(true);
    if (active) {
      const banner = create('aside', '');
      banner.className = 'golf-demo-banner';
      banner.setAttribute('aria-label',tr('Demo-Modus','Demo mode'));
      const leave = create('button',tr('Demo verlassen','Exit demo'));
      leave.type = 'button'; leave.onclick = () => setMode(false);
      const title = create('strong',tr('🐻 Rheinis Golfwelt · Demo','🐻 Rheini’s Golf World · Demo'));
      banner.append(title,leave);
      document.querySelector('main').before(banner);
      const leaveSettings = leave.cloneNode(true); leaveSettings.id='golfGuestDemoOpen';leaveSettings.onclick = leave.onclick;
      settings.querySelector('h2').after(leaveSettings);
      if (data.demoFixture && !data.demoReady && globalThis.GolfDemoSeed?.finish) {
        try {
          const next=JSON.parse(JSON.stringify(data));
          globalThis.GolfDemoSeed.finish(next,{placeKey:globalThis.GolfPersonal.courseKey,whs:globalThis.GolfbagWHS,dreams:globalThis.golfMissionDreams?.()||[]});
          if (!globalThis.GolfPersonal.validate(next.golfPersonalV1)) throw Error('Invalid sample modules');
          next.demoReady=true;
          store.setItem('golfExperience1',JSON.stringify(next));data=next;
        } catch (error) { console.error('Demo setup',error); }
      }

      return;
    }
    settings.querySelector('h2').after(enter);
    const homeWorld = document.getElementById('homeGolfWorld');
    if (homeWorld) {
      const homeEntry = create('button','');
      homeEntry.type = 'button'; homeEntry.id = 'golfDemoHomeOpen';
      homeEntry.onclick = enter.onclick;
      const icon = create('span','🐻'); icon.setAttribute('aria-hidden','true');
      const title = create('b',tr('Demo ausprobieren','Try the demo'));
      const hint = create('small',tr('Rheinis Golfwelt entdecken','Explore Rheini’s golf world'));
      homeEntry.append(icon,title,hint);
      homeWorld.after(homeEntry);
    }
    if (!welcome) return;
    const own = create('button',tr('Meine eigene Golfwelt starten','Start my own Golf World')); own.type = 'button';
    own.onclick = () => welcome.close();
    const entry = enter.cloneNode(true); entry.removeAttribute('id');entry.onclick = enter.onclick; entry.className = 'secondary';
    const heading = create('h2',tr('Schön, dass du da bist! ⛳','Glad you’re here! ⛳')); heading.id = 'golfWelcomeTitle';
    const info = create('p',tr('An manche Runden erinnerst du dich wegen des Scores. An andere wegen der Leute im Flight oder der Aussicht vom Abschlag. Hier ist Platz für beides.','Some rounds you remember for the score. Others you remember for the company or the view from the tee. There’s room for both here.'));
    const demoInfo=create('p',tr('Neugierig? In Rheinis Demo kannst du alles ausprobieren, ohne deine eigenen Daten zu verändern.','Curious? Explore Rheini’s demo without changing your own data.'));
    demoInfo.className='guest-welcome-note';
    welcome.replaceChildren(heading,info,own,entry,demoInfo);
    try { if (!native.getItem('golfWelcomeSeen1') && !data.profile) welcome.showModal(); } catch {}
  }
  document.documentElement.classList.toggle('golf-demo-mode', active);
  globalThis.GolfDemo = Object.freeze({active, store, seed, mount});
})();
