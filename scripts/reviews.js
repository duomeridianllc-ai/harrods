window.localeReady.then(({t,lang,locale,count,num,usd,stock}) => {
  const section = document.getElementById('reviews');
  const viewport = section.querySelector('.review-window');
  const track = section.querySelector('.review-track');
  const nav = section.querySelector('.review-nav');
  const notice = section.querySelector('.review-announcement');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const votePrefix = section.dataset.reviewScope + ':reviews:vote:';
  let paused = false;
  let hovered = false;
  let touching = false;
  let inView = false;
  let timer;
  let motion = null;

  function readVote(key) {
    try { return localStorage.getItem(votePrefix + key); } catch { return null; }
  }

  function markVisible() {
    const count = Number(getComputedStyle(viewport).getPropertyValue('--cards'));
    Array.from(track.children).forEach((card, index) => {
      if (index >= count && card.contains(document.activeElement)) viewport.focus({preventScroll: true});
      card.inert = index >= count;
      if (card.inert) card.setAttribute('aria-hidden', 'true');
      else card.removeAttribute('aria-hidden');
    });
  }

  function schedule() {
    clearTimeout(timer);
    if (!paused && !reduced.matches && !hovered && !touching && !document.hidden && inView &&
        !section.matches(':focus-within') && !motion) {
      timer = setTimeout(() => move(1), 11000);
    }
  }

  // The next real card is already beside the viewport. Rotate the DOM after it
  // has slid into position, so the last-to-first step has the same direction.
  function settle() {
    if (!motion) return;
    const {animation, forward} = motion;
    motion = null;
    if (forward) {
      if (track.firstElementChild.contains(document.activeElement)) viewport.focus({preventScroll: true});
      track.append(track.firstElementChild);
    }
    if (animation) { animation.onfinish = null; animation.cancel(); }
    markVisible();
    schedule();
  }

  function move(direction, manual = false) {
    if (motion) return;
    clearTimeout(timer);
    const forward = direction > 0;
    const step = track.children[1].getBoundingClientRect().left - track.children[0].getBoundingClientRect().left;
    if (!forward) track.prepend(track.lastElementChild);
    const next = forward ? track.children[1] : track.firstElementChild;
    if (manual) notice.textContent = t('Reviews') + ': ' + next.querySelector('h3').textContent + '.';
    motion = {forward, animation: null};
    if (reduced.matches) { settle(); return; }
    const shifted = 'translateX(-' + step + 'px)';
    motion.animation = track.animate(
      [{transform: forward ? 'none' : shifted}, {transform: forward ? shifted : 'none'}],
      {duration: 360, easing: 'cubic-bezier(.25,.65,.3,1)', fill: 'both'}
    );
    motion.animation.onfinish = settle;
  }

  function paintVote(card, choice) {
    const valid = choice === 'Yes' || choice === 'No';
    for (const button of card.querySelectorAll('[data-vote]')) {
      button.setAttribute('aria-pressed', String(valid && choice === button.dataset.vote));
    }
    card.querySelector('.vote-status').textContent = valid ? t('vote','Your vote') + ': ' + t(choice) : t('Be the first to provide feedback', 'Be the first to provide feedback');
  }

  section.classList.add('is-carousel');
  viewport.tabIndex = 0;
  nav.hidden = false;
  const feedbackCards = Array.from(track.querySelectorAll('.review-feedback'), feedback => {
    feedback.hidden = false;
    const card = feedback.closest('.review-card');
    paintVote(card, readVote(card.dataset.key));
    return card;
  });
  markVisible();
  if (feedbackCards.length) {
    track.addEventListener('click', event => {
      const button = event.target.closest('[data-vote]');
      if (!button || button.getAttribute('aria-pressed') === 'true') return;
      const card = button.closest('.review-card');
      const choice = button.dataset.vote;
      try { localStorage.setItem(votePrefix + card.dataset.key, choice); } catch { /* The vote still applies to this visit. */ }
      paintVote(card, choice);
      notice.textContent = card.querySelector('h3').textContent + ' · ' + t('vote','Your vote') + ': ' + t(choice);
    });

    window.addEventListener('storage', event => {
      for (const card of feedbackCards) {
        if (event.key === null || event.key === votePrefix + card.dataset.key) paintVote(card, readVote(card.dataset.key));
      }
    });
  }

  for (const button of nav.querySelectorAll('[data-move]')) {
    button.addEventListener('click', () => move(Number(button.dataset.move), true));
  }
  viewport.addEventListener('keydown', event => {
    if (event.target !== viewport || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (event.key === ' ' && !reduced.matches) {
      event.preventDefault();
      if (!event.repeat) {
        paused = !paused;
        notice.textContent = paused ? t('paused', 'Automatic rotation paused.') : t('resume', 'Automatic rotation will resume when you leave the reviews.');
        schedule();
      }
      return;
    }
    if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    move(event.key === 'ArrowRight' ? 1 : -1, true);
  });
  let touch = null;
  viewport.addEventListener('touchstart', event => {
    touch = event.touches.length === 1 && !event.target.closest('button') ? event.touches[0] : null;
  }, {passive:true});
  viewport.addEventListener('touchend', event => {
    if (touch && event.changedTouches.length) {
      const dx = event.changedTouches[0].clientX - touch.clientX;
      const dy = event.changedTouches[0].clientY - touch.clientY;
      if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.4) move(dx < 0 ? 1 : -1, true);
    }
    touch = null;
  }, {passive:true});
  viewport.addEventListener('touchcancel', () => { touch = null; });
  for (const type of ['touchstart','touchend','touchcancel']) {
    section.addEventListener(type, event => { touching = event.touches.length > 0; schedule(); }, {passive:true});
  }
  section.addEventListener('pointerenter', event => { hovered = event.pointerType !== 'touch'; schedule(); });
  section.addEventListener('pointerleave', () => { hovered = false; schedule(); });
  section.addEventListener('focusin', schedule);
  section.addEventListener('focusout', () => queueMicrotask(schedule));
  document.addEventListener('visibilitychange', schedule);
  const syncMotion = () => {
    const arrows = t('keyBrowse','Use the left and right arrow keys to browse reviews.');
    viewport.setAttribute('aria-description', reduced.matches ? arrows : arrows + ' ' + t('keyPause','Press Space to pause or resume automatic rotation.'));
    viewport.setAttribute('aria-keyshortcuts', reduced.matches ? 'ArrowLeft ArrowRight' : 'ArrowLeft ArrowRight Space');
    settle();
    schedule();
  };
  reduced.addEventListener('change', syncMotion);
  syncMotion();
  let lastWidth = viewport.clientWidth;
  new ResizeObserver(() => {
    if (lastWidth === viewport.clientWidth) return;
    lastWidth = viewport.clientWidth;
    settle();
    markVisible();
    schedule();
  }).observe(viewport);
  new IntersectionObserver(entries => {
    inView = entries[entries.length - 1].isIntersecting;
    schedule();
  }).observe(viewport);
});
