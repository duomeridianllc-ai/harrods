const test=require('node:test');
const assert=require('node:assert/strict');
const {createHmac,randomBytes}=require('node:crypto');
const {configure,config,receive,orders}=require('../lib/trio-hook');
const {readTotals}=require('../lib/trio-orders');
process.env.TRIO_WEBHOOK_KEY=randomBytes(32).toString('hex');
const secret=randomBytes(24).toString('hex');
const now=Date.parse('2026-01-02T01:00Z'),date='2026-01-01';
const purchase={evento:'tracking.compra',criadoEm:new Date(now).toISOString(),dados:{pedido:{id:'private-order'},itens:[{titulo:'Real Luxury Trio',quantidade:4}]}};
function headers(raw,t=now/1000){
  return {'x-kango-event-id':'evt','x-kango-signature':'t='+t+',v1='+createHmac('sha256',secret).update('evt.'+t+'.').update(raw).digest('hex')};
}
test('secret round trip, reject tampering and expired deliveries',async()=>{
  let stored;
  await configure(secret,(_,b)=>stored=b);
  assert(!stored.includes(secret));
  const read=()=>config(async()=>({stream:stored}));
  assert.equal((await read()).secret,secret);
  const raw=Buffer.from(JSON.stringify(purchase));
  assert.equal(await receive(raw,headers(raw,now/1000-301),now,read),401);
  assert.equal(await receive(Buffer.concat([raw,Buffer.from(' ')]),headers(raw),now,read),401);
  assert.equal(await receive(raw,{},now,read),401);
});
test('one approved order per retry, no stored customer data, manual cutoffs respected',async()=>{
  const files=[];
  const send=async body=>{
    const raw=Buffer.from(JSON.stringify(body,null,2));
    assert.equal(await receive(raw,headers(raw),now,async()=>({id:'id',secret}),async(pathname,value)=>files.push({pathname,value})),200);
  };
  await send({...purchase,evento:'tracking.checkout_iniciado'});
  await send({...purchase,dados:{itens:[{titulo:'Other'}]}});
  await send({...purchase,teste:true});
  await send(purchase);await send(purchase);
  assert(!JSON.stringify(files).includes('private-order'));
  const load=d=>orders(d,async({prefix})=>({blobs:files.filter(f=>f.pathname.startsWith(prefix))}));
  assert.deepEqual(await load(date),[now]);
  for(const offset of [-1000,1000]){
    const result=await readTotals([date],async()=>({stream:'1',blob:{uploadedAt:new Date(now+offset)}}),load);
    assert.equal(result.total,offset<0?2:1);
  }
});
