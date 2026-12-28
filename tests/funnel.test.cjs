// Requires Playwright and Chrome. Run node --test tests/*.test.* with Node 22.12+.
// External requests (including Kango carts and UTMify) are intercepted.
const test = require('node:test');
const assert = require('node:assert/strict');
const { realpath, readdir, readFile } = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const shop = 'https://shop.example.test/trio/';
const checkout = 'https://pay.fragrancelux.store/c/abcdef1234567890abcdef1234567890?k=test%2Bcart';
const api = 'https://checkout.kangocheckout.com/api/v1/vitrine';
const product = {id:'b4547804-69df-4571-9da3-33b4614efca8', titulo:'Real Luxury Trio', moeda:'USD', preco:12990, variantes:[]};
const campaign = {
  utm_source: 'meta', utm_medium: 'paid', utm_campaign: 'verão & trio',
  utm_content: 'vídeo + 1', utm_term: 'a/b', fbclid: 'click-123', src: 'feed', sck: 'a|b',
};

const pixel = 'https://cdn.utmify.com.br/scripts/pixel/pixel.js';
const utms = 'https://cdn.utmify.com.br/scripts/utms/latest.js';

async function checkTracking(page) {
  const data = await page.evaluate(() => ({
    id: window.pixelId,
    scripts: [...document.scripts].filter(s => s.src.includes('cdn.utmify.com.br')).map(s => s.src),
    attrs: document.querySelector('script[data-utmify-prevent-subids]')?.getAttributeNames(),
    legacy: typeof window.fbq
  }));
  assert.equal(data.id, '6b25b33e54af432558601c14');
  assert.deepEqual(data.scripts.sort(), [pixel, utms]);
  assert.ok(data.attrs.includes('data-utmify-prevent-xcod-sck'));
  assert.equal(data.legacy, 'undefined');
}

test('every funnel page has the current offer and one copy of each script', async () => {
  const pages = ['index.html', 'advertorial.html', ...(await readdir(path.join(root, 'jornal'), { recursive: true }))
    .filter(name => name.endsWith('.html')).map(name => path.join('jornal', name))];
  let firstPair;
  for (const name of pages) {
    const html = await readFile(path.join(root, name), 'utf8');
    assert.ok(html.includes('US$129.90') && !html.includes('US$79.90'), name);
    const pair = html.match(/<head>\s*(<script>.*?<\/script>\s*<script>.*?<\/script>)/)?.[1];
    assert.ok(pair, name);
    firstPair ??= pair;
    assert.equal(pair, firstPair, name);
    assert.equal(html.split('atob("').length, 3, name);
    assert.equal(html.split('src="/_vercel/insights/script.js"').length, 2, name);
    assert.doesNotMatch(html, /scripts\/(campaign|meta-pixel)\.js|1195497449566718/);
  }
  assert.ok(!(await readFile(path.join(root, 'assets/search.js'), 'utf8')).includes('US$79.90'));
});

async function openShop(t, options = {}, offer = product) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, channel: process.env.CHROMIUM_PATH ? undefined : 'chrome', args: ['--host-resolver-rules=MAP * ~NOTFOUND'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ locale: 'en-US', serviceWorkers: 'block', ...options });
  page.setDefaultTimeout(5000);
  const errors = [], exits = [], carts = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.href === 'https://shop.example.test/_vercel/insights/script.js')
      return route.fulfill({ contentType:'text/javascript', body:'' });
    if (url.href.startsWith(shop)) {
      const relative = decodeURIComponent(url.pathname.slice('/trio/'.length));
      const file = await realpath(path.resolve(root, relative)).catch(() => null);
      if (!file?.startsWith(root + path.sep)) return route.fulfill({ status: 404 });
      return route.fulfill({ path: file, ...(file.endsWith('.html') ? {contentType:'text/html; charset=utf-8'} : {}) });
    }
    if ([pixel, utms].includes(url.href)) {
      return route.fulfill({ contentType:'text/javascript', body:'' });
    }
    if (url.href === 'https://get.geojs.io/v1/ip/country') {
      return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, body: 'US' });
    }
    if (url.href.startsWith(api + '/')) {
      const request = route.request();
      const headers = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'X-Kango-Key, Content-Type',
        'Access-Control-Allow-Methods':'GET, POST, OPTIONS'};
      if (request.method() === 'OPTIONS') return route.fulfill({status:204,headers});
      if (!request.headers()['x-kango-key']?.startsWith('kgo_pub_')) errors.push('Missing public key');
      if (url.href === api + '/produtos/' + product.id + '?pais=US' && request.method() === 'GET') {
        return route.fulfill({headers, json:offer});
      }
      if (url.href === api + '/carrinhos' && request.method() === 'POST') {
        carts.push(request.postDataJSON());
        return route.fulfill({status:201, headers, json:{checkoutUrl:checkout}});
      }
    }
    if (url.href === checkout) {
      exits.push(url.href);
      return route.fulfill({ status: 204 });
    }
    errors.push('Unexpected external request to ' + url.origin);
    return route.abort();
  });
  return {page, exits, carts};
}

async function checkRedirect(session, button, quantity, attributes) {
  const {page,exits,carts} = session;
  await Promise.all([page.waitForResponse(checkout), page.locator(button).click()]);
  assert.deepEqual(exits,[checkout]);
  assert.equal(carts.length,1);
  const body = carts[0];
  assert.deepEqual(body.itens,[{productId:product.id,quantidade:quantity}]);
  assert.deepEqual(body.atributos,attributes);
  assert.match(body.carrinhoDoSite,/^[a-f0-9]{64}$/);
  assert.equal(body.pais,'US');
}

test('UTMify across journal search, advertorial, product and cart', async t => {
  const session = await openShop(t);
  const {page} = session;
  await page.goto(shop + 'jornal/index.html');
  await checkTracking(page);
  const q = 'Creed Aventus';
  const search = page.locator('.ptl-search--header [name=q]');
  await search.fill(q);
  await search.press('Enter');
  await page.waitForURL('**/jornal/search.html?*');
  assert.equal(new URL(page.url()).searchParams.get('q'), q);
  await checkTracking(page);
  await page.locator('.ptl-searchpage-list a[href*="advertorial.html"]').click();
  await page.waitForURL('**/advertorial.html*');
  await checkTracking(page);
  await page.locator('.ptl-cta-btn').first().click();
  await page.waitForURL('**/trio/index.html*');
  await page.locator('#add-to-cart:enabled').waitFor();
  assert.ok(await page.locator('.price-line s').isVisible());
  assert.equal(await page.locator('.price-line s').textContent(), 'US$899.90');
  await checkTracking(page);
  const returns = 'https://www.fragrancenet.com/help/returns_cancellations';
  assert.equal(await page.locator('a[href*="returns_cancellations"]').getAttribute('href'), returns);

  await page.locator('#add-to-cart').click();
  for (const [n, price] of [[1, '129.90'], [2, '259.80'], [3, '389.70'], [4, '519.60']]) {
    if (n > 1) await page.locator('#bag-more').click();
    const subtotal = await page.locator('.bag-subtotal strong').textContent();
    assert.equal(subtotal.replace(/\s/g,''), '$' + price);
  }
  await checkRedirect(session,'.bag-continue',4,{});
});

test('cart persists and a new campaign takes precedence over stored UTMs', async t => {
  const session = await openShop(t);
  const {page} = session;
  await page.goto(shop + 'index.html');
  await page.evaluate(() => {
    localStorage.setItem('utm_campaign','previous');
    localStorage.setItem('utm_campaign_exp',new Date(Date.now()+60000).toISOString());
  });
  await page.locator('#quantity').fill('4');
  await page.locator('#add-to-cart').click();
  const next = {utm_source: 'google', gclid: 'next+click'};
  await page.goto(shop + 'index.html?' + new URLSearchParams(next));
  await page.locator('.view-cart').click();
  await checkTracking(page);
  await checkRedirect(session,'.bag-continue',4,next);
});

test('mobile checkout works without browser storage or UTMify', async t => {
  const session = await openShop(t, {viewport: {width: 390, height: 844}, isMobile: true});
  const {page} = session;
  await page.route('https://cdn.utmify.com.br/**', route => route.abort());
  await page.addInitScript(() => {
    for (const area of ['sessionStorage','localStorage'])
      Object.defineProperty(window, area, {get() { throw new DOMException('Blocked', 'SecurityError'); }});
    Object.defineProperty(navigator, 'globalPrivacyControl', {value: true});
  });
  await page.goto(shop + 'jornal/category/style.html?' + new URLSearchParams(campaign));
  await page.locator('.ptl-header-shop').evaluate(a => a.click());
  await page.waitForURL(shop + 'index.html');
  await page.locator('#quantity').fill('4');
  await page.locator('#add-to-cart').click();
  assert.equal(await page.evaluate(() => typeof window.fbq), 'undefined');
  await checkRedirect(session,'.bag-continue',4,{});
});

test('direct checkout with approved UTMs works even if the Pixel script is blocked', async t => {
  const session = await openShop(t, {viewport:{width:390,height:844},isMobile:true,locale:'pt-BR'});
  const {page} = session;
  await page.route('https://cdn.utmify.com.br/**',route => route.abort());
  await page.goto(shop+'index.html?'+new URLSearchParams({...campaign,email:'redacted', placement:'feed'}));
  await page.locator('#quantity').fill('2');
  assert.equal(await page.evaluate(() => typeof window.fbq),'undefined');
  await checkRedirect(session,'.buy-now',2,campaign);
});

for (const [moeda, preco, precoDe, expected] of [
  ['BRL', 74312, null, 'R$5.148,00'],
  ['EUR', 12128, null, '€840,00'],
  ['BRL', 74312, 92599, 'R$925,99'],
]) {
  test('mobile comparison after price lookup: ' + expected, async t => {
    const {page} = await openShop(t, {locale:'pt-BR', viewport:{width:390,height:844}},
      {...product, moeda, preco, precoDe});
    await page.goto(shop + 'index.html');
    await page.locator('.buy-now:enabled').waitFor();
    const sale = await page.locator('.price-line strong').textContent();
    assert.equal(sale.replace(/\s/g,''), (moeda === 'BRL' ? 'R$' : '€') + (preco / 100).toFixed(2).replace('.',','));
    const comparison = page.locator('.price-line s');
    assert.ok(await comparison.isVisible());
    assert.equal((await comparison.textContent()).replace(/\s/g,''), expected);
    await page.locator('#add-to-cart').click();
    assert.equal(await page.locator('.bag-subtotal strong').textContent(), sale);
  });
}

test('German sales copy survives product lookup', async t => {
  const {page} = await openShop(t, {locale:'de-DE', viewport:{width:390,height:844}});
  await page.goto(shop + 'index.html');
  await page.locator('.buy-now:enabled').waitFor();
  assert.equal(await page.locator('.price-line dt').first().textContent(), 'Preis');
  assert.equal(await page.locator('#reviews-title').textContent(), 'Kundenbewertungen');
  assert.equal(await page.locator('.brand').textContent(), 'Von Creed, Sospiro und Xerjoff');
  await page.locator('#add-to-cart').click();
  assert.ok(await page.locator('.bag-continue').isEnabled());
});

test('newsletter keeps the email on failure and clears it only after storage confirms', async t => {
  const {page} = await openShop(t, {locale:'pt-BR'});
  const attempts = [];
  await page.route('**/api/newsletter', route => {
    attempts.push(route.request().postDataJSON());
    return route.fulfill({status:attempts.length === 1 ? 503 : 204});
  });
  await page.goto(shop + 'index.html');
  const email = page.locator('#footer-email');
  const button = page.getByRole('button',{name:'Quero me inscrever'});
  await email.fill('invalid');
  await button.click();
  assert.equal(attempts.length,0);
  await email.fill('test@example.com');
  await button.click();
  await page.getByText(/Não foi possível salvar/).waitFor();
  assert.equal(await email.inputValue(),'test@example.com');
  await button.click();
  await page.getByText('Inscrição confirmada!').waitFor();
  assert.equal(await email.inputValue(),'');
  assert.deepEqual(attempts[1],{email:'test@example.com',language:'pt',consent:true,website:''});
});

test('Kango receives only unexpired UTMify campaign fields on an untagged PDP', async t => {
  const session = await openShop(t);
  const {page} = session;
  await page.goto(shop + 'index.html');
  await page.evaluate(() => {
    localStorage.setItem('utm_source','feed');
    localStorage.setItem('utm_source_exp',new Date(Date.now()+60000).toISOString());
    localStorage.setItem('utm_term','expired');
    localStorage.setItem('utm_term_exp',new Date(0).toISOString());
  });
  await checkRedirect(session,'.buy-now',1,{utm_source:'feed'});
});
