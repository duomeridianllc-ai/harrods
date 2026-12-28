(() => {
  const locale = 'en-GB';
  const lang = 'en';
  const country = 'GB';
  const number = new Intl.NumberFormat(locale);
  const gbpFormat = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'GBP',
    currencyDisplay: 'symbol',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const copy = {
    'Your cart': 'Your basket',
    empty: 'Your basket is empty.',
    checkingPrice: 'Checking live availability…',
    noPrice: 'Checkout is temporarily unavailable.',
    retryPrice: 'Try again',
    openingCheckout: 'Opening checkout…',
    checkoutFailed: 'Checkout could not be opened. Please try again.',
    subscribe: 'Subscribe',
    subscribed: 'Subscription confirmed.',
    signupFailed: 'Could not save your email. Please try again.',
    emailEmpty: 'Enter your email address.',
    invalid: 'Enter a valid email address.',
    Reviews: 'Reviews',
    vote: 'Your vote',
    Yes: 'Yes',
    No: 'No',
    paused: 'Automatic rotation paused.',
    resume: 'Automatic rotation will resume when you leave the reviews.',
    keyBrowse: 'Use the left and right arrow keys to browse reviews.',
    keyPause: 'Press Space to pause or resume automatic rotation.',
  };

  const t = (key, fallback = key) => copy[key] ?? fallback;
  const gbp = n => gbpFormat.format(n);
  const stock = n => n === 0 ? '0 units left' : 'Only ' + n + (n === 1 ? ' unit left' : ' units left');
  const count = (n, _key, enForms) => {
    const forms = enForms.split('~');
    return number.format(n) + ' ' + (n === 1 ? forms[0] : forms.at(-1));
  };

  const ctx = { locale, lang, country, t, count, gbp, usd: gbp, stock, num: n => number.format(n) };
  window.shopLocale = ctx;
  document.documentElement.lang = locale;
  const shippingEl = document.getElementById('shipping');
  if (shippingEl) shippingEl.textContent = 'FREE UK DELIVERY';
  document.documentElement.dataset.localeReady = 'true';
  window.localeReady = Promise.resolve(ctx);
})();
