const { createHash } = require('node:crypto');
const { put, head } = require('@vercel/blob');

const emailPattern = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const languages = new Set('en fr de es it nl pt pl sv da nb fi'.split(' '));

module.exports = async function newsletter(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).end();
  }
  if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')
    return res.status(403).end();
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || ''))
    return res.status(415).end();
  if (Number(req.headers['content-length']) > 2048) return res.status(413).end();

  let data;
  try { data = req.body; } catch { return res.status(400).end(); }
  if (data?.website || data?.consent !== true || typeof data.email !== 'string')
    return res.status(400).end();
  const email = data.email.trim().toLowerCase();
  const local = email.split('@')[0];
  if (email.length > 254 || local.length > 64 || !emailPattern.test(email) ||
      local.startsWith('.') || local.endsWith('.') || local.includes('..'))
    return res.status(422).end();
  if (!process.env.BLOB_READ_WRITE_TOKEN) return res.status(503).end();

  const language = languages.has(data.language) ? data.language : 'en';
  const record = {email, language, subscribedAt:new Date().toISOString(), consent:'footer-v1'};
  const key = 'newsletter/' + createHash('sha256').update(email).digest('hex') + '.json';
  try {
    await put(key, JSON.stringify(record), {
      access:'private', contentType:'application/json', addRandomSuffix:false, allowOverwrite:false
    });
  } catch {
    // A concurrent or repeated signup must not overwrite the original consent.
    try { await head(key); } catch { return res.status(503).end(); }
  }
  return res.status(204).end();
};
