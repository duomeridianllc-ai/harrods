window.localeReady.then(({locale}) => {
  const banner = document.querySelector('.delivery-banner');
  const dateLabel = document.getElementById('delivery-date');
  const orderWindow = banner.querySelector('.delivery-window');
  const countdown = document.getElementById('delivery-countdown');
  const initialWindowMs = 20 * 60 * 1000;
  const renewalWindowMs = 6 * 60 * 60 * 1000;
  const dayMs = 24 * 60 * 60 * 1000;
  const dateFormat = new Intl.DateTimeFormat(locale, {
    weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC'
  });
  let schedule;
  let displayedWindow;
  let wakeup;

  function initialSchedule(initialDeadline) {
    const visit = new Date(initialDeadline - initialWindowMs);
    // Freeze the visitor's original civil date. UTC arithmetic below represents calendar days.
    const date = new Date(Date.UTC(visit.getFullYear(), visit.getMonth(), visit.getDate() + 5));
    const weekday = date.getUTCDay();
    if (weekday === 0 || weekday === 6) date.setUTCDate(date.getUTCDate() + (weekday === 6 ? 2 : 1));
    return {initialDeadline, initialEstimate: date.getTime()};
  }

  function showEstimate(initialEstimate, windowIndex) {
    const businessDays = windowIndex * 3;
    const startWeekday = new Date(initialEstimate).getUTCDay();
    const weekends = Math.floor((startWeekday - 1 + businessDays) / 5);
    const estimate = new Date(initialEstimate + (businessDays + 2 * weekends) * dayMs);
    dateLabel.dateTime = estimate.toISOString().slice(0, 10);
    dateLabel.textContent = dateFormat.format(estimate);
  }

  function updateDelivery() {
    clearTimeout(wakeup);
    if (!schedule) return;
    const now = Date.now();
    // Calculate every boundary from the same persisted deadline, even after a long absence.
    const windowIndex = now < schedule.initialDeadline ? 0 :
      1 + Math.floor((now - schedule.initialDeadline) / renewalWindowMs);
    if (windowIndex !== displayedWindow) {
      showEstimate(schedule.initialEstimate, windowIndex);
      displayedWindow = windowIndex;
    }
    const msLeft = schedule.initialDeadline + windowIndex * renewalWindowMs - now;
    const seconds = Math.ceil(msLeft / 1000);
    const hours = windowIndex ? Math.floor(seconds / 3600) + ':' : '';
    const minutes = String(Math.floor(seconds / 60) % 60).padStart(2, '0');
    countdown.textContent = hours + minutes + ':' + String(seconds % 60).padStart(2, '0');
    orderWindow.hidden = false;
    banner.hidden = false;
    if (!document.hidden) wakeup = setTimeout(updateDelivery, (msLeft - 1) % 1000 + 1);
  }

  const key = 'side-effect-delivery-deadline';
  let deadline = Date.now() + initialWindowMs;
  try {
    const saved = Number(sessionStorage.getItem(key));
    if (Number.isSafeInteger(saved) && saved > 0) deadline = saved;
    else sessionStorage.setItem(key, String(deadline));
  } catch { /* Keep the in-memory schedule when storage is unavailable. */ }
  schedule = initialSchedule(deadline);
  updateDelivery();
  window.addEventListener('pageshow', updateDelivery);
  window.addEventListener('pagehide', () => clearTimeout(wakeup));
  document.addEventListener('visibilitychange', updateDelivery);
});
