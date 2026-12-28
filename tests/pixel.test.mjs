import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('UTMify configuration is pixel first, UTMs second with both exclusions', () => {
  const html = readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const configs = [...html.matchAll(/atob\("([^"]+)"\)/g)].map(([,encoded]) => {
    const bytes = Buffer.from(encoded,'base64');
    const key = bytes.subarray(1,1+bytes[0]);
    return JSON.parse(bytes.subarray(1+key.length).map((b,i)=>b^key[i%key.length]).toString());
  });
  assert.deepEqual(configs, [
    {url:'https://cdn.utmify.com.br/scripts/pixel/pixel.js',attributes:[],
      globals:[{name:'pixelId',value:'6b25b33e54af432558601c14'}]},
    {url:'https://cdn.utmify.com.br/scripts/utms/latest.js',attributes:[
      {name:'data-utmify-prevent-xcod-sck',value:''},
      {name:'data-utmify-prevent-subids',value:''}
    ]}
  ]);
});
