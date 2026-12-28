const {createHmac,timingSafeEqual} = require('node:crypto');
const {list}=require('@vercel/blob');
const {days,summarize}=require('../lib/funnel');

const cookie='__Host-offer';
const same=(a,b)=>a.length===b.length && timingSafeEqual(Buffer.from(a),Buffer.from(b));
const digest=value=>createHmac('sha256',process.env.FUNNEL_KEY).update(value).digest('hex');

async function readDay(date) {
  const events=[];
  let cursor;
  do {
    const page=await list({prefix:'offer/v1/'+date+'/',limit:1000,cursor});
    for(const {pathname} of page.blobs){
      const match=pathname.split('/').pop().match(/^(\d{13})_(journal|story|product|cart|direct|bag)_([a-f0-9]{24})_([A-Z]{2})-/);
      if(match)events.push({time:Number(match[1]),stage:match[2],id:match[3],country:match[4]});
    }
    cursor=page.cursor;
  } while(cursor);
  return events;
}

module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('X-Robots-Tag','noindex');
  if(!process.env.FUNNEL_KEY) return res.status(503).end();
  const now=Date.now();
  if(req.method==='POST' && !['approved','kango'].includes(req.query?.source)){
    if(req.headers.origin!=='https://'+req.headers.host || req.headers['content-type']!=='application/json')
      return res.status(403).end();
    const logout=req.body?.logout===true;
    const pass=req.body?.password;
    if(!logout && (typeof pass!=='string'||pass.length>128||!same(digest(pass),digest(process.env.FUNNEL_KEY))))
      return res.status(401).end();
    const ttl=logout?0:7*86400;
    const exp=now+ttl*1000;
    const value=logout?'':exp+'.'+digest('dashboard:'+exp);
    res.setHeader('Set-Cookie',cookie+'='+value+'; Path=/; Max-Age='+ttl+'; Secure; HttpOnly; SameSite=Strict');
    return res.status(204).end();
  }

  const token=(req.headers.cookie||'').match(/(?:^|;\s*)__Host-offer=(\d{13})\.([a-f0-9]{64})(?:;|$)/);
  if(!token || +token[1]<=now || !same(token[2],digest('dashboard:'+token[1])))return res.status(401).end();
  if(req.method==='POST'){
    if(req.headers.origin!=='https://'+req.headers.host || req.headers['content-type']!=='application/json')
      return res.status(403).end();
    try{
      if(req.query.source==='kango'){
        const ok=await require('../lib/trio-hook').configure(req.body?.secret);
        return res.status(ok?204:400).end();
      }
      const saved=await require('../lib/trio-orders').saveTotal(req.body,now);
      return res.status(saved?204:400).end();
    }catch{return res.status(503).end();}
  }
  if(req.method!=='GET')return res.status(405).end();
  const dates=days(req.query.period,now);
  if(req.query.source==='approved'){
    try{
      const hook=require('../lib/trio-hook');
      const [sales,state]=await Promise.all([require('../lib/trio-orders').readTotals(dates,undefined,hook.orders),hook.status()]);
      return res.json({...sales,state});
    }
    catch{return res.status(503).end();}
  }
  if(req.query.source==='meta')return res.json(await require('../lib/meta').report(dates));
  if(req.query.source==='sales')return res.json(await require('../lib/sales').sales(dates));
  try {
    const history=JSON.parse(process.env.FUNNEL_HISTORY);
    const events=(await Promise.all(dates.map(readDay))).flat();
    return res.json({now,...summarize(events,dates,history)});
  } catch { return res.status(503).end(); }
};
