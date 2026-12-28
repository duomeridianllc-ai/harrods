const test=require('node:test');
const assert=require('node:assert/strict');
const {report}=require('../lib/meta');
const env={META_AD_ACCOUNT_ID:'12345678',META_BUSINESS_ID:'98765432'};
const dates=['2026-01-01'];
test('pending setup never requests Meta',async()=>{
  assert.deepEqual(await report(dates,env,()=>assert.fail()),{account:'5678',business:'5432',status:'pending'});
});
test('Meta permission errors do not expose credentials',async()=>{
  const result=await report(dates,{...env,META_ADS_TOKEN:'secret'},async()=>Response.json({error:{code:190,message:'secret'}},{status:400}));
  assert.equal(result.status,'auth');
  assert(!JSON.stringify(result).includes('secret'));
});
test('separate account reach and paginated campaign reports',async()=>{
  const result=await report(dates,{...env,META_ADS_TOKEN:'secret'},async(url,options)=>{
    assert.equal(options.headers.Authorization,'Bearer secret');
    assert(!url.href.includes('secret'));
    assert.equal(url.origin,'https://graph.facebook.com');
    if(!url.pathname.endsWith('/insights'))return Response.json({currency:'BRL',timezone_name:'America/Sao_Paulo'});
    const params=url.searchParams;
    assert.deepEqual(JSON.parse(params.get('time_range')),{since:dates[0],until:dates[0]});
    if(params.get('level')==='account')return Response.json({data:[{spend:'30',impressions:'1000',inline_link_clicks:'15',reach:'455'}]});
    if(params.has('after'))return Response.json({data:[{campaign_id:'2',campaign_name:'Test',spend:'20'}]});
    return Response.json({data:[{campaign_id:'1',campaign_name:'Test',spend:'10'}],paging:{next:'next',cursors:{after:'next'}}});
  });
  assert.equal(result.total.reach,455);
  assert.equal(result.total.cpc,2);
  assert.equal(result.total.ctr,0.015);
  assert.equal(result.campaigns[0].id,'2');
  assert.equal(result.campaigns[1].cpc,null);
});
