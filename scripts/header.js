(() => {

  const periodMs = 6 * 60 * 60 * 1000;
  const offerKey = 'fragrancenet.offer.startedAt.v1';
  const timer = document.querySelector('.fn-countdown');
  const clock = timer.querySelector('time');
  const productLinks = document.querySelectorAll('#collection-products a[href]');
  let startedAt = Date.now();
  let timerHandle;

  // Store the first visit once. Every six-hour boundary follows from that instant.
  function restoreStart(carriedStart) {
    const now = Date.now();
    const useCarry = Number.isSafeInteger(carriedStart) && carriedStart > 0 && carriedStart <= now;
    if (useCarry) startedAt = carriedStart;
    let stored = false;
    for (const name of ['localStorage', 'sessionStorage']) {
      try {
        const storage = window[name];
        const saved = Number(storage.getItem(offerKey));
        if (!useCarry && Number.isSafeInteger(saved) && saved > 0 && saved <= now) {
          startedAt = saved;
        } else {
          startedAt = Math.min(startedAt, now);
          storage.setItem(offerKey, String(startedAt));
        }
        stored = true;
        break;
      } catch {
        // Some file origins and private sessions only allow an in-memory timer.
      }
    }
    // Separate file URLs can have isolated storage. Carry only the offer's start time.
    if (location.protocol === 'file:' || !stored) {
      for (const link of productLinks) link.hash = 'offer-start=' + startedAt;
    }
  }

  function renderTime() {
    clearTimeout(timerHandle);
    const elapsed = Math.max(0, Date.now() - startedAt);
    const remaining = periodMs - (elapsed % periodMs);
    const seconds = Math.ceil(remaining / 1000);
    const h = Math.floor(seconds / 3600);
    const m = Math.floor(seconds / 60) % 60;
    const s = seconds % 60;
    clock.textContent = [h, m, s].map(part => String(part).padStart(2, '0')).join(':');
    clock.dateTime = 'PT' + seconds + 'S';
    timer.hidden = false;
    if (!document.hidden) {
      timerHandle = setTimeout(renderTime, remaining % 1000 || 1000);
    }
  }

  const carriedStart = /^#offer-start=(\d+)$/.exec(location.hash);
  const returnStart = location.hash.startsWith('#product-') && new URLSearchParams(location.search).get('offer-start');
  restoreStart(Number(carriedStart ? carriedStart[1] : returnStart));
  renderTime();
  document.addEventListener('visibilitychange', renderTime);
  window.addEventListener('pageshow', renderTime);
  window.addEventListener('storage', event => {
    if (event.key === offerKey) {
      restoreStart();
      renderTime();
    }
  });

})();
