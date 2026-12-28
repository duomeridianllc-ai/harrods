const {put} = require('@vercel/blob');
const {createHmac} = require('node:crypto');
const {day} = require('../lib/funnel');

module.exports = async (req,res) => {
  res.setHeader('Cache-Control','no-store');
  if (req.method !== 'POST') return res.status(405).end();
  const h = req.headers;
  if (h['sec-fetch-site'] !== 'same-origin' || !h.origin || h.origin !== 'https://' + h.host)
    return res.status(403).end();
  if (!/^application\/json(;|$)/i.test(h['content-type'] || '') || Number(h['content-length']) > 256)
    return res.status(400).end();
  if (h.dnt==='1' || h['sec-gpc']==='1' || /bot|crawler|spider|headless|facebookexternalhit|preview/i.test(h['user-agent']||'')) return res.status(204).end();
  let body;
  try { body=req.body; } catch { return res.status(400).end(); }
  const {stage,session}=body||{};
  if (!['journal','story','product','cart','direct','bag'].includes(stage) ||
      typeof session!=='string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(session)) return res.status(400).end();
  if (!process.env.FUNNEL_KEY || !process.env.BLOB_READ_WRITE_TOKEN) return res.status(503).end();
  const id=createHmac('sha256',process.env.FUNNEL_KEY).update('visit:'+session).digest('hex').slice(0,24);
  const country=/^[A-Z]{2}$/.test(h['x-vercel-ip-country']) ? h['x-vercel-ip-country'] : 'XX';
  const now=Date.now();
  try {
    await put('offer/v1/'+day(now)+'/'+[now,stage,id,country].join('_'), '1',
      {access:'private',addRandomSuffix:true,ttlDays:10});
    return res.status(204).end();
  } catch { return res.status(503).end(); }
};
