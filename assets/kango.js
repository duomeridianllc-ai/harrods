// This storefront identifier is public by design. Never place a Kango secret or Meta token here.
export const PRODUCT_ID = 'b4547804-69df-4571-9da3-33b4614efca8';
export const PUBLIC_KEY = 'kgo_pub_bfdPNNMh-wc6Nsy-SD1H_Ls009M4TXjttXROi4WXxb8';
const STORE_API = 'https://checkout.kangocheckout.com/api/v1/vitrine';
const CHECKOUT_HOST = 'pay.fragrancelux.store';
const LANGUAGES = 'en de fr pt es it nl pl sv da no fi cs ja ro'.split(' ');
export const MAX_KITS = 4;

export function cartIdentity() {
  const storageKey = 'trio.kango.cart.v1';
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved?.expires > Date.now() && /^[0-9a-f]{64}$/.test(saved.id)) return saved.id;
  } catch { /* Storage is optional. */ }
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const id = Array.from(bytes, x => x.toString(16).padStart(2,'0')).join('');
  try {
    localStorage.setItem(storageKey, JSON.stringify({ id, expires: Date.now() + 86400000 }));
  } catch { /* Reuse the identifier in memory for this page. */ }
  return id;
}

export function checkoutTarget(checkoutUrl) {
  const url = new URL(checkoutUrl);
  if (url.origin !== 'https://' + CHECKOUT_HOST || url.username || url.password ||
      !/^\/c\/[a-zA-Z0-9_-]{16,128}$/.test(url.pathname)) throw Error('invalid_checkout');
  // The checkout URL includes Kango's own query parameters. Preserve them verbatim.
  return url.href;
}

export function parseProduct(data) {
  if (data.id !== PRODUCT_ID || !Number.isSafeInteger(data.preco) || data.preco <= 0 ||
      !/^[A-Z]{3}$/.test(data.moeda) || !Array.isArray(data.variantes) || data.variantes.length > 1)
    throw Error('invalid_product');
  const sku = data.variantes[0] || data;
  if (!sku.id || !Number.isSafeInteger(sku.preco) || sku.preco <= 0) throw Error('invalid_variant');
  return {
    id: data.id, name: data.titulo, currency: data.moeda, cents: sku.preco,
    compare: Number.isSafeInteger(sku.precoDe) && sku.precoDe > sku.preco ? sku.precoDe : null,
    variantId: data.variantes.length ? sku.id : undefined
  };
}

export function buildCart(product, qty, attributes, visitorId, country, language) {
  if (product.id !== PRODUCT_ID || !Number.isInteger(qty) || qty < 1 || qty > MAX_KITS)
    throw Error('invalid_item');
  const item = { productId: product.id, quantidade: qty };
  if (product.variantId) item.variantId = product.variantId;
  const payload = { itens: [item], atributos: attributes, carrinhoDoSite: visitorId };
  if (/^[A-Z]{2}$/.test(country)) payload.pais = country;
  const lang = ['nb','nn'].includes(language) ? 'no' : language;
  if (LANGUAGES.includes(lang)) payload.idioma = lang;
  return payload;
}

// In production buyers call Kango directly. Only the local test server provides /local/vitrine.
export function storefront(country, language) {
  const local = ['127.0.0.1','localhost'].includes(location.hostname);
  const base = local ? '/local/vitrine' : STORE_API;
  let visitorId;

  async function request(path, payload) {
    const headers = local ? {} : { 'X-Kango-Key': PUBLIC_KEY };
    if (payload) headers['Content-Type'] = 'application/json';
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 12000);
    try {
      const response = await fetch(base + path, {
        method: payload ? 'POST' : 'GET', headers, credentials: 'omit',
        body: payload && JSON.stringify(payload), signal: abort.signal,
        cache: 'no-store', redirect: 'error', referrerPolicy: 'strict-origin'
      });
      if (!response.ok) {
        const info = await response.json().catch(() => null);
        throw Error(info?.error?.code || 'checkout_unavailable');
      }
      return await response.json();
    } finally { clearTimeout(timeout); }
  }

  return {
    async product() {
      const query = /^[A-Z]{2}$/.test(country) ? '?pais=' + country : '';
      return parseProduct(await request('/produtos/' + PRODUCT_ID + query));
    },
    async checkout(product, qty, attributes) {
      visitorId ||= cartIdentity();
      const payload = buildCart(product, qty, attributes, visitorId, country, language);
      const { checkoutUrl } = await request('/carrinhos', payload);
      if (local && document.documentElement.dataset.preview === 'offline' &&
          checkoutUrl === '/local/checkout:' + qty) return checkoutUrl;
      return checkoutTarget(checkoutUrl);
    }
  };
}
