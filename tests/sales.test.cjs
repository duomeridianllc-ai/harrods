const test=require('node:test');
const assert=require('node:assert/strict');
const {sales}=require('../lib/sales');
const dates=['2026-01-01','2026-01-02'];
const query=rows=>sales(dates,'postgres://test.neon.tech/db',async(url,options)=>{
  assert.deepEqual(JSON.parse(options.body).params,dates);
  return Response.json({rows});
});
test('missing or ambiguous store, disabled Kango and connection failure do not report zero',async()=>{
  for(const [stores,ready,status] of [[0,0,'missing'],[2,2,'ambiguous'],[1,0,'inactive']])
    assert.deepEqual(await query([{stores,ready}]),{status});
  assert.deepEqual(await sales(dates,'invalid'),{status:'unavailable'});
});
test('separate currencies, missing order amounts and zero sales',async()=>{
  const row={stores:'1',ready:'1'};
  assert.deepEqual(await query([row]),{status:'ready',orders:0,totals:[]});
  const r=await query([{...row,currency:'BRL',orders:'2',priced:'2',revenue:'99.99'},{...row,currency:'USD',orders:'1',priced:'0'}]);
  assert.equal(r.orders,3);
  assert.deepEqual(r.totals,[{currency:'BRL',orders:2,revenue:99.99},{currency:'USD',orders:1,revenue:null}]);
});
