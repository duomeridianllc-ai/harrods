(() => {
  const date = new Intl.DateTimeFormat('en-GB', {day:'numeric', month:'long', year:'numeric'});
  const timer = document.querySelector('.ptl-promobar-timer');
  function refresh() {
    const now = new Date();
    const end = new Date(now);
    end.setHours(23,59,59,999);
    const count = Math.floor((end-now)/1000);
    const pad = value => String(Math.floor(value)).padStart(2,'0');
    if (timer) timer.textContent = 'Ends in ' + pad(count/3600)+'h '+pad(count/60%60)+'m '+pad(count%60)+'s';
    const label = date.format(now);
    document.querySelectorAll('[data-today]').forEach(el => {
      if (el.textContent !== label) el.textContent = label;
    });
  }
  refresh();
  setInterval(refresh,1000);
  document.querySelector('.ptl-newsletter-form')?.addEventListener('submit', event => {
    event.preventDefault();
    event.target.textContent='Subscription preview complete. No subscription was sent.';
  });
  const [copy, x, facebook] = document.querySelectorAll('.ptl-share-btn');
  copy?.addEventListener('click',async () => {
    try { await navigator.clipboard.writeText(location.origin + location.pathname); copy.lastChild.textContent = 'Copied!'; }
    catch { copy.lastChild.textContent='Unable to copy'; }
    setTimeout(()=>copy.lastChild.textContent='Copy link',2500);
  });
  const trio = document.querySelector('.ptl-header-shop');
  for (const button of [x, facebook]) {
    button?.addEventListener('click', event => {
      event.preventDefault();
      location.assign(trio.href);
    });
  }
})();
