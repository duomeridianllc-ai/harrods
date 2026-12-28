import { storefront, MAX_KITS as trioStock } from '../assets/kango.js';
import { campaign } from '../assets/attribution.js';

// Kango creates the checkout via POST, so UTMify cannot decorate a payment link.
function checkoutAttribution() {
  if (navigator.globalPrivacyControl || navigator.doNotTrack === '1') return {};
  const tags = campaign(location.search);
  try {
    if (localStorage.getItem('trio.meta.choice.v1') === 'deny') return {};
    if (Object.keys(tags).length) return tags;
    const saved = new URLSearchParams();
    for (const name of ['utm_source','utm_medium','utm_campaign','utm_content','utm_term','src']) {
      if (Date.parse(localStorage.getItem(name + '_exp')) > Date.now()) {
        const value = localStorage.getItem(name);
        if (value) saved.set(name, value);
      }
    }
    return campaign(saved);
  } catch { return tags; }
}

function units(value, minimum) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(trioStock, Math.max(minimum, Math.trunc(n))) : minimum;
}

window.localeReady.then(async ({t, locale, lang, stock, country}) => {
  const UK_PRICE_PENCE = 14990;
  const UK_COMPARE_PENCE = 89990;
  const gbpFormatter = new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    currencyDisplay: 'symbol',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const money = pence => gbpFormatter.format(pence / 100);
  const api = storefront('GB', 'en');
  let product;
  let loading = false;
  let pending = false;
  const el = id => document.getElementById(id);
  const drawer = el('shopping-cart');
  const buy = document.querySelector('.buy-now');
  const checkout = drawer.querySelector('.bag-continue');
  const quantity = el('quantity');
  const bagQuantity = el('bag-quantity');
  const add = el('add-to-cart');
  const productStatus = el('checkout-status');
  const bagStatus = drawer.querySelector('.bag-checkout-status');
  const retry = el('retry-product');
  const storageKey = 'real-luxury-trio-quantity';
  let total = 0;
  let storage;
  const opener = document.querySelector('.view-cart');
  const reservation = drawer.querySelector('.bag-reservation');
  const reservationKey = storageKey + '-until';
  let deadline = 0;
  let timer;
  let returnFocus;
  function tick() {
    clearTimeout(timer);
    if (!total) return;
    const seconds = Math.ceil((deadline - Date.now()) / 1000);
    if (seconds <= 0) { save(0); return; }
    reservation.querySelector('strong').textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2,'0');
    timer = setTimeout(tick, Math.min(1000, deadline - Date.now()));
  }
  function save(n) {
    total = units(n, 0);
    if (!total) deadline = 0;
    else if (!deadline) deadline = Date.now() + 900000;
    try { storage?.setItem(reservationKey, String(deadline)); storage?.setItem(storageKey, String(total)); } catch { /* In-memory cart remains usable. */ }
    render();
    tick();
  }
  function selection(n) {
    const selected = units(n, 1);
    quantity.value = selected;
    buy.disabled = !product || pending;
    el('quantity-less').disabled = selected === 1;
    el('quantity-more').disabled = selected === trioStock;
  }
  function render() {
    bagQuantity.value = total;
    el('bag-less').disabled = total <= 1;
    el('bag-more').disabled = pending || total === trioStock;
    if (add) add.disabled = pending || !product || total === trioStock;
    checkout.disabled = pending || !product || !total;
    buy.disabled = pending || !product;
    if (!total) showStatus(bagStatus, '');
    drawer.querySelector('.bag-item').hidden = !total;
    el('bag-message').textContent = total === 0 ? t('empty','Your cart is empty.') : '';
    reservation.hidden = !total;
    const compare = product?.compare;
    drawer.querySelector('.bag-savings').hidden = !total || !compare;
    drawer.querySelector('.bag-comparison').parentElement.hidden = !compare;
    if (compare) {
      drawer.querySelector('.bag-savings strong').textContent = money((compare - product.cents) * total);
      drawer.querySelector('.bag-comparison').textContent = money(compare);
    }
    drawer.querySelector('.bag-stock').textContent = stock(trioStock-total);
    drawer.querySelector('.bag-limit').hidden = total !== trioStock;
    el('cart-count').hidden = !total;
    opener.hidden = !product;
    el('unit-price').textContent = product ? money(product.cents) : '…';
    drawer.querySelector('.bag-subtotal strong').textContent = product ? money(total * product.cents) : '…';
    el('cart-count').textContent = total;
    document.querySelector('.view-cart').setAttribute('aria-label',t('Your cart','Your cart')+' · '+total);
    el('quantity-stock').textContent = stock(trioStock);
  }
  function openDrawer(trigger) {
    if (drawer.open || pending || !product) return;
    returnFocus = trigger;
    document.documentElement.style.setProperty('--cart-scrollbar', (innerWidth-document.documentElement.clientWidth)+'px');
    drawer.showModal();
    drawer.querySelector('.bag-close').focus();
  }
  drawer.addEventListener('click',event=>{
    if(!pending && event.target === drawer && event.clientX < drawer.getBoundingClientRect().left) drawer.close();
  });
  drawer.addEventListener('close',()=>{
    document.documentElement.style.removeProperty('--cart-scrollbar');
    (returnFocus?.disabled ? opener : returnFocus)?.focus({preventScroll:true});
  });
  quantity.disabled = false;
  selection(quantity.value);
  let saved;
  try {
    storage = window.sessionStorage;
    saved = storage.getItem(storageKey);
  } catch { storage = undefined; }
  deadline = Number(storage?.getItem(reservationKey)) || 0;
  save(deadline && deadline <= Date.now() ? 0 : saved ?? total);
  el('quantity-less').onclick = () => selection(quantity.valueAsNumber - 1);
  el('quantity-more').onclick = () => selection(quantity.valueAsNumber + 1);
  quantity.oninput = () => { if (quantity.value) selection(quantity.value); };
  quantity.onblur = () => selection(quantity.value);
  if (add) add.onclick = () => { save(total + units(quantity.value,1)); openDrawer(add); document.dispatchEvent(new Event('offer:cart')); };
  opener.onclick = () => openDrawer(opener);
  drawer.querySelector('.bag-close').onclick = () => drawer.close();
  el('bag-less').onclick = () => save(Math.max(1,total - 1));
  el('bag-more').onclick = () => save(total + 1);
  bagQuantity.oninput = () => { if (bagQuantity.value) save(units(bagQuantity.value,1)); };
  bagQuantity.onblur = () => { if (total) save(units(bagQuantity.value,1)); };
  el('bag-remove').onclick = () => { save(0); drawer.querySelector('.bag-close').focus(); };
  function showStatus(target, message) {
    target.textContent = message;
    target.hidden = !message;
  }

  async function loadProduct() {
    if (loading) return;
    loading = true;
    retry.hidden = true;
    showStatus(productStatus, t('checkingPrice'));
    try {
      const live = await api.product();
      product = {
        ...live,
        currency: 'GBP',
        cents: UK_PRICE_PENCE,
        compare: UK_COMPARE_PENCE,
      };
      const price = document.querySelector('.price-line');
      price.querySelector('strong').textContent = money(product.cents);
      price.querySelector('s').textContent = money(product.compare);
      document.querySelector('[property="product:price:amount"]').content = (product.cents / 100).toFixed(2);
      document.querySelector('[property="product:price:currency"]').content = 'GBP';
      showStatus(productStatus, '');
    } catch {
      product = undefined;
      showStatus(productStatus, t('noPrice'));
      retry.textContent = t('retryPrice');
      retry.hidden = false;
    } finally {
      loading = false;
      render();
    }
  }

  function setPending(value) {
    pending = value;
    for (const control of [quantity, bagQuantity, el('bag-remove'), el('bag-less'),
      el('quantity-more'), el('quantity-less'), drawer.querySelector('.bag-close')]) {
      control.disabled = value;
    }
    selection(quantity.value);
    if (value) el('quantity-more').disabled = el('quantity-less').disabled = true;
    render();
    if (value) el('bag-less').disabled = true;
  }

  async function startCheckout(fromCart) {
    if (pending || !product) return;
    if (fromCart && (!total || Date.now() >= deadline)) {
      save(0);
      return;
    }
    const qty = fromCart ? total : units(quantity.value, 1);
    const status = fromCart ? bagStatus : productStatus;
    showStatus(fromCart ? productStatus : bagStatus, '');
    setPending(true);
    showStatus(status, t('openingCheckout'));
    try {
      const url = await api.checkout(product, qty, checkoutAttribution());
      if (fromCart && (!total || Date.now() >= deadline)) throw Error('expired');
      document.dispatchEvent(new Event(fromCart ? 'offer:bag' : 'offer:direct'));
      window.location.assign(url);
    } catch {
      setPending(false);
      showStatus(status, t('checkoutFailed'));
    }
  }
  drawer.addEventListener('cancel', e => { if (pending) e.preventDefault(); });
  window.addEventListener('pageshow', e => {
    if (!e.persisted) return;
    setPending(false);
    showStatus(productStatus, '');
    showStatus(bagStatus, '');
    tick();
  });
  buy.onclick = () => startCheckout(false);
  checkout.onclick = () => startCheckout(true);
  retry.onclick = loadProduct;
  loadProduct();
});
