(() => {
  if (navigator.globalPrivacyControl || navigator.doNotTrack === '1' || navigator.webdriver) return;
  const key = 'trio.visit';
  let session, last;
  try {
    [session, last] = (sessionStorage.getItem(key) || '').split('.');
  } catch {}
  function record(stage) {
    try {
      const now = Date.now();
      if (!session || !(now - Number(last) < 1800000)) session = crypto.randomUUID();
      last = now;
      try { sessionStorage.setItem(key, session + '.' + last); } catch {}
      fetch('/api/visita', {
        method:'POST', credentials:'omit', referrerPolicy:'no-referrer', keepalive:true,
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({stage,session})
      }).catch(() => {});
    } catch { /* Measurement must never interrupt navigation. */ }
  }
  const path = location.pathname;
  const stage = path.includes('/jornal/') ? 'journal' : path.endsWith('/advertorial.html') ? 'story' : 'product';
  if (stage === 'product') {
    for (const action of ['cart','direct','bag'])
      document.addEventListener('offer:' + action, () => record(action));
  }
  if (document.prerendering) document.addEventListener('prerenderingchange', () => record(stage), {once:true});
  else record(stage);
})();
