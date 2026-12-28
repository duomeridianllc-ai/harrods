const test=require('node:test');
const assert=require('node:assert/strict');
const {saveTotal,readTotals}=require('../lib/trio-orders');
const now=Date.parse('2026-03-02T01:00Z'),date='2026-03-01';
test('daily totals replace prior counts, keep zero distinct from missing and roll up weeks',async()=>{
  const rows=new Map();
  const write=(key,value)=>rows.set(key,value);
  const read=key=>rows.has(key)?{stream:rows.get(key)}:null;
  assert.deepEqual(await readTotals([date],read),{recorded:0,total:null});
  for(const count of [0,1,1]){
    assert.equal(await saveTotal({date,count},now,write),true);
    assert.deepEqual(await readTotals([date,'2026-02-28'],read),{recorded:1,total:count});
  }
  assert.equal(rows.size,1);
  for(const count of [-1,0.5,'1',null])assert.equal(await saveTotal({date,count},now,write),false);
  assert.equal(await saveTotal({date:'2026-03-02',count:1},now,write),false);
});
test('cannot write sales without login',async()=>{
  process.env.FUNNEL_KEY='test';
  const res={setHeader(){},status(code){this.code=code;return this},end(){}};
  await require('../api/funil')({method:'POST',query:{source:'approved'},headers:{}},res);
  assert.equal(res.code,401);
});
test('coverage lists actual dates including explicit zero and webhook sales, skipping unknown days',async()=>{
  const dates=['2026-02-27','2026-02-28','2026-03-01'];
  const read=async path=>path.includes(dates[1])?{stream:'0'}:null;
  const result=await readTotals(dates,read,async d=>d===dates[2]?[now]:[]);
  assert.deepEqual(result.recordedDates,dates.slice(1));
  assert.equal(result.total,1);
});
