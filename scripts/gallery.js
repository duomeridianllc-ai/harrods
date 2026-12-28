(() => {
  const mobile = matchMedia('(max-width: 760px)');
  const strip = document.querySelector('.gallery .views');
  const slides = document.querySelector('.gallery .photograph');
  const choices = Array.from(strip.querySelectorAll('input'));
  function revealThumbnail(choice) {
    const thumb = choice.parentElement.getBoundingClientRect();
    const bounds = strip.getBoundingClientRect();
    if (thumb.left < bounds.left) strip.scrollLeft += thumb.left - bounds.left;
    else if (thumb.right > bounds.right) strip.scrollLeft += thumb.right - bounds.right;
  }
  function showChoice() {
    if (!mobile.matches) return;
    const index = choices.findIndex(choice => choice.checked);
    slides.scrollLeft = index * slides.getBoundingClientRect().width;
    revealThumbnail(choices[index]);
  }
  slides.addEventListener('scroll', () => {
    if (!mobile.matches || !slides.getBoundingClientRect().width) return;
    const index = Math.round(slides.scrollLeft / slides.getBoundingClientRect().width);
    const choice = choices[index];
    if (choice && !choice.checked) {
      choice.checked = true;
      revealThumbnail(choice);
    }
  }, {passive: true});
  strip.addEventListener('change', showChoice);
  new ResizeObserver(showChoice).observe(slides);
  mobile.addEventListener('change', showChoice);
})();
