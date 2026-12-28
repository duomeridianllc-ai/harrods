// Run from a trusted terminal with the private store token. No public export endpoint.
import { list, get } from '@vercel/blob';
import { writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

function field(value) {
  const safe = /^[=+@-]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"','""') + '"';
}
const rows = ['email,language,subscribed_at,consent'];
let cursor;
do {
  const page = await list({ prefix:'newsletter/', cursor });
  for (const {pathname} of page.blobs) {
    if (!/^newsletter\/[a-f0-9]{64}\.json$/.test(pathname)) continue;
    const result = await get(pathname, {access:'private'});
    if (result?.statusCode !== 200) throw Error('Could not read all subscriptions.');
    const {email,language,subscribedAt,consent} = await new Response(result.stream).json();
    rows.push([email, language, subscribedAt, consent].map(field).join(','));
  }
  cursor = page.cursor;
} while (cursor);
const path = join(homedir(), 'newsletter-' + Date.now() + '.csv');
await writeFile(path, '\uFEFF' + rows.join('\r\n') + '\r\n', {flag:'wx',mode:0o600});
console.log(rows.length - 1, 'subscriptions exported to', path);
