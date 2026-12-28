const {createCipheriv,createDecipheriv,createHmac,randomBytes,timingSafeEqual}=require('node:crypto');
const {put,get,list}=require('@vercel/blob');
const {day}=require('./funnel');
const configPath='trio/config/kango.bin';
const key=()=>Buffer.from(process.env.TRIO_WEBHOOK_KEY,'hex');
const options={access:'private',addRandomSuffix:false,allowOverwrite:true};
const read=path=>get(path,{access:'private',useCache:false});
const receipt=id=>'trio/config/verified-'+id;

async function configure(secret,write=put){
  if(typeof secret!=='string'||!/^\S{8,300}$/.test(secret))return false;
  const iv=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',key(),iv);
  const enc=Buffer.concat([cipher.update(secret,'utf8'),cipher.final()]);
  await write(configPath,Buffer.concat([iv,cipher.getAuthTag(),enc]),options);
  return true;
}
async function config(fetchBlob=read){
  const f=await fetchBlob(configPath);
  if(!f)return null;
  const bytes=Buffer.from(await new Response(f.stream).arrayBuffer());
  const iv=bytes.subarray(0,12);
  const cipher=createDecipheriv('aes-256-gcm',key(),iv);
  cipher.setAuthTag(bytes.subarray(12,28));
  const secret=Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString();
  return {secret,id:iv.toString('hex')};
}
async function status(){
  const c=await config();
  if(!c)return 'missing';
  const file=await read(receipt(c.id));
  if(!file)return 'pending';
  await file.stream.cancel();
  return 'verified';
}
function signed(raw,headers,secret,now){
  const id=headers['x-kango-event-id'];
  const parts=Object.fromEntries(String(headers['x-kango-signature']).split(',').map(p=>p.trim().split('=')));
  if(!id||!/^\d{10}$/.test(parts.t)||!/^([a-f0-9]{64})$/i.test(parts.v1)||Math.abs(Math.floor(now/1000)-Number(parts.t))>300)return false;
  const mac=createHmac('sha256',secret).update(id+'.'+parts.t+'.').update(raw).digest();
  return timingSafeEqual(mac,Buffer.from(parts.v1,'hex'));
}
function purchase(body,now){
  if(body?.evento!=='tracking.compra'||body.teste===true||body.dados?.teste===true)return null;
  const items=body.dados?.itens;
  if(!Array.isArray(items)||!items.length)throw Error('Missing items');
  const product='b4547804-69df-4571-9da3-33b4614efca8';
  if(!items.some(i=>i?.produto===product||i?.produtoId===product||i?.variante===product||
    String(i?.titulo).trim().toLowerCase()==='real luxury trio'))return null;
  const time=Date.parse(body.criadoEm);
  const order=body.dados.pedido?.id;
  if(!Number.isFinite(time)||time>now+300000||!['string','number'].includes(typeof order)||!String(order).trim())throw Error('Missing purchase data');
  const hash=createHmac('sha256',key()).update('order:'+String(order).trim()).digest('hex');
  return 'trio/paid/'+day(time)+'/'+time+'_'+hash;
}
async function receive(raw,headers,now=Date.now(),settings=config,write=put){
  if(!headers['x-kango-event-id']||!headers['x-kango-signature'])return 401;
  const c=await settings();
  if(!c)return 503;
  if(!signed(raw,headers,c.secret,now))return 401;
  let path;
  try{path=purchase(JSON.parse(raw.toString('utf8')),now);}catch{return 400;}
  if(path)await write(path,'1',options);
  await write(receipt(c.id),'1',options);
  return 200;
}
async function orders(date,listing=list){
  const rows=new Map();
  let cursor;
  do{
    const page=await listing({prefix:'trio/paid/'+date+'/',cursor,limit:1000});
    for(const {pathname} of page.blobs){
      const m=pathname.match(/\/(\d{13})_([a-f0-9]{64})$/);
      if(m)rows.set(m[2],Math.min(rows.get(m[2])??Infinity,+m[1]));
    }
    cursor=page.cursor;
  }while(cursor);
  return [...rows.values()];
}
module.exports={configure,config,status,receive,orders};
