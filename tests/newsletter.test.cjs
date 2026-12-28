const test = require('node:test');
const assert = require('node:assert/strict');
const blob = require('@vercel/blob');
const body = {email:'Test@example.com', language:'pt', consent:true};
const headers = {'content-type':'application/json', 'sec-fetch-site':'same-origin'};

test('newsletter only accepts explicit valid signups and keeps one private record', async t => {
  const saved = new Map();
  const calls = [];
  const previous = process.env.BLOB_READ_WRITE_TOKEN;
  t.after(() => {
    if (previous === undefined) delete process.env.BLOB_READ_WRITE_TOKEN;
    else process.env.BLOB_READ_WRITE_TOKEN = previous;
  });
  t.mock.method(blob, 'put', async (key, value, options) => {
    calls.push({key, options});
    if (saved.has(key) || saved.size) throw Error('unavailable');
    saved.set(key, JSON.parse(value));
  });
  t.mock.method(blob, 'head', async key => {
    if (!saved.has(key)) throw Error('missing');
    return {pathname:key};
  });
  const newsletter = require('../api/newsletter.js');
  const send = (data=body, method='POST', h=headers) => newsletter({method,headers:h,body:data},{
    setHeader(){}, status(code){return {end:()=>code};}
  });
  delete process.env.BLOB_READ_WRITE_TOKEN;
  assert.equal(await send(),503);
  process.env.BLOB_READ_WRITE_TOKEN = 'stub';
  assert.equal(await send(body,'GET'),405);
  assert.equal(await send({...body, consent:false}),400);
  assert.equal(await send({...body, website:'bot'}),400);
  assert.equal(await send({...body, email:'a@b'}),422);
  assert.equal(await send(body,'POST',{...headers,'sec-fetch-site':'cross-site'}),403);
  assert.equal(calls.length,0);
  assert.equal(await send(),204);
  assert.equal(await send({...body,email:'test@example.com'}),204);
  assert.equal(saved.size,1);
  assert.equal(calls[0].options.access,'private');
  assert.equal(calls[0].options.allowOverwrite,false);
  assert.match(calls[0].key,/^newsletter\/[a-f0-9]{64}\.json$/);
  assert.equal(saved.get(calls[0].key).language,'pt');
  assert.equal(await send({...body,email:'new@example.com'}),503);
});
