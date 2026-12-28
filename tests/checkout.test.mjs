// Run locally with Node 22.12+ using node --test tests/*.test.mjs. All network calls are stubbed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { campaign } from '../assets/attribution.js';
import { PRODUCT_ID, buildCart, parseProduct, cartIdentity, storefront, checkoutTarget } from '../assets/kango.js';

const raw = { id:PRODUCT_ID,titulo:'Real Luxury Trio',moeda:'USD',preco:12990,precoDe:null,variantes:[] };
const product = parseProduct(raw);
const visitor = '89abcdef01234567'.repeat(4);
const tags = {utm_source:'meta',utm_medium:'paid_social',utm_campaign:'a + b & c',utm_content:'criativo #2',utm_term:'conjunto 1',fbclid:'test-click'};
const target = 'https://pay.fragrancelux.store/c/' + 'abcdef01'.repeat(4) + '?k=test%2Bsigned';

test('Only supported attribution fields are retained, even on a deep link', () => {
  const params = new URLSearchParams({...tags,email:'example',token:'example',price:'1',country:'PT',fbp:'bad',utm_id:'42',src:'origin',sck:'a'});
  assert.deepEqual(campaign(params), {...tags,utm_id:'42',src:'origin',sck:'a'});
  assert.deepEqual(campaign('?utm_campaign=&sck=%01&fbclid='+ 'a'.repeat(1025)), {});
});
test('All 4 quantities use one product line, no price, quantity suffix or PII', () => {
  for (let n=1;n<=4;n++) {
    const body = buildCart(product,n,tags,visitor,'US','en');
    assert.deepEqual(body,{itens:[{productId:PRODUCT_ID,quantidade:n}],atributos:tags,carrinhoDoSite:visitor,pais:'US',idioma:'en'});
  }
  for(const n of [0,5,NaN,2.5,'1']) assert.throws(()=>buildCart(product,n,{},visitor));
});
test('Do not guess a variant or substitute a product', () => {
  const variant = {id:'variant-demo',preco:2990,precoDe:3990};
  const one = parseProduct({...raw,variantes:[variant]});
  assert.equal(buildCart(one,1,tags,visitor,'BR','pt').itens[0].variantId,variant.id);
  assert.equal(one.cents,2990);
  assert.throws(()=>parseProduct({...raw,variantes:[variant,variant]}));
  assert.throws(()=>parseProduct({...raw,id:'another-id'}));
  assert.throws(()=>parseProduct({...raw,preco:-1}));
});
test('Price and currency reflect the market and exact number added', () => {
  const item = parseProduct({...raw,moeda:'BRL',preco:74894});
  assert.equal(item.cents * 2 / 100,1497.88);
  assert.equal(item.currency,'BRL');
  assert.equal(buildCart(product,1,{},visitor,'NO','nb').idioma,'no');
});
test('Only an HTTPS checkout on this store may receive the redirect, preserving the opaque query', () => {
  assert.equal(checkoutTarget(target),target);
  for (const invalid of ['javascript:void(0)',target.replace('https','http'),target.replace('.store','.store.example.com'),
    target.replace('pay.', 'x@pay.'),target.replace('/c/', '/another/'),'/local/checkout:1','https://pay.fragrancelux.store/']) {
    assert.throws(()=>checkoutTarget(invalid));
  }
});
test('Cart handles are random, reused in one browser and optional storage can fail', () => {
  const memory = new Map();
  globalThis.localStorage = { getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v) };
  const id = cartIdentity();
  assert.match(id,/^[a-f0-9]{64}$/);
  assert.equal(cartIdentity(),id);
  memory.clear();
  assert.notEqual(cartIdentity(),id);
  delete globalThis.localStorage;
  assert.match(cartIdentity(),/^[a-f0-9]{64}$/);
});
test('Production paths use the official storefront, no secret, and two-step lookup / cart', async t => {
  globalThis.location = {hostname:'example.com'};
  const seen = [];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    seen.push([url,options]);
    return Response.json(options.method==='GET'?raw:{checkoutUrl:target});
  });
  const api = storefront('US','en');
  assert.equal(await api.checkout(await api.product(),4,tags),target);
  const prefix = 'https://checkout.kangocheckout.com/api/v1/vitrine';
  assert.deepEqual(seen.map(a=>a[0]),[prefix+'/produtos/'+PRODUCT_ID+'?pais=US',prefix+'/carrinhos']);
  for (const [,options] of seen) {
    assert.ok(options.headers['X-Kango-Key'].startsWith('kgo_pub_'));
    assert.equal(options.headers.Authorization,undefined);
    assert.equal(options.credentials,'omit');
    assert.equal(options.redirect,'error');
  }
  assert.deepEqual(JSON.parse(seen[1][1].body).atributos,tags);
});
test('Failed network or Kango response never silently falls back, retry reuses same cart', async t => {
  globalThis.location = {hostname:'example.com'};
  const used = [];
  t.mock.method(globalThis,'fetch',async (_,options)=>{
    used.push(JSON.parse(options.body).carrinhoDoSite);
    if (used.length === 1) throw Error('offline');
    if (used.length === 2) return Response.json({error:{code:'origem_nao_liberada'}},{status:403});
    if (used.length === 3) return Response.json({checkoutUrl:'https://example.net'});
    return Response.json({checkoutUrl:target});
  });
  const api = storefront('US','en');
  await assert.rejects(api.checkout(product,2,tags),/offline/);
  await assert.rejects(api.checkout(product,2,tags),/origem_nao_liberada/);
  await assert.rejects(api.checkout(product,2,tags),/invalid_checkout/);
  assert.equal(await api.checkout(product,2,tags),target);
  assert.equal(new Set(used).size,1);
});
