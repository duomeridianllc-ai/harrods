const test=require('node:test');
const assert=require('node:assert/strict');
const {days,summarize}=require('../lib/funnel');
const time=Date.parse('2026-01-01T03:00:00Z');
test('Brasília days cross year boundaries',()=>{
  assert.deepEqual(days('today',time-1),days('yesterday',time));
  assert.equal(days('week',time)[0],'2025-12-26');
});
test('historical views do not inflate sessions, checkout paths are distinct',()=>{
  const events=['journal','product','product','cart','bag','direct','direct'].map((stage,i)=>({stage,time:time+i,id:i===6?'b':'a',country:'BR'}));
  events.push({stage:'product',time:time-1,id:'c'});
  const d=summarize(events,days('week',time),{until:time,rows:[[time-3600000,5,2,7]]});
  assert.equal(d.unique.product,1);
  assert.equal(d.counts.product,9);
  assert.equal(d.unique.checkout,2);
  assert.equal(d.converted,1);
  assert.equal(d.reached,1);
  assert.equal(d.series[6].direct,2);
  assert.equal(d.series[6].bag,1);
  assert.equal(d.last,time+2);
  assert.deepEqual(d.byStage.product,{BR:2});
  assert.deepEqual(d.byStage.checkout,{BR:3});
  assert.equal(d.lastCountry,'BR');
  assert.deepEqual(d.recent[0],{time:time+6,stage:'direct',country:'BR'});
});
test('dashboard rejects anonymous reads and cross-origin logins',async()=>{
  process.env.FUNNEL_KEY='test';
  const api=require('../api/funil');
  const res={setHeader(){},status(n){this.code=n;return this},end(){}};
  await api({method:'GET',headers:{}},res);
  assert.equal(res.code,401);
  await api({method:'POST',headers:{host:'localhost',origin:'https://other','content-type':'application/json'},body:{password:'test'}},res);
  assert.equal(res.code,403);
});
test('latest activity is limited, anonymous and sorted across countries',()=>{
  const events=Array.from({length:25},(_,i)=>({
    time:time+i,id:'private',stage:i===24?'cart':'product',country:i===23?'PT':null
  }));
  const d=summarize(events.reverse(),days('today',time),{until:time,rows:[]});
  assert.equal(d.lastCountry,'PT');
  assert.deepEqual(d.byStage.product,{PT:1,XX:23});
  assert.deepEqual(d.byStage.cart,{XX:1});
  assert.equal(d.recent.length,20);
  assert.deepEqual(d.recent.at(-1),{time:time+5,stage:'product',country:'XX'});
});
test('journey follows ordered steps, counts each session once and separates paths',()=>{
  const paths=[
    ['journal','journal'],['story','product','cart','cart','bag','bag'],
    ['product','direct'],['bag','product','cart'],['cart','product'],['direct']
  ];
  const events=paths.flatMap((path,id)=>path.map((stage,i)=>({time:time+i,id,stage})));
  const d=summarize(events.reverse(),days('today',time),{until:time,rows:[[time,500,9,80]]});
  assert.deepEqual(d.journey,{visits:5,product:4,cart:2,bag:1,direct:1});
});
test('overview deduplicates redirects across paths and includes unmatched checkouts only in totals',()=>{
  const paths=[['product','direct','direct'],['product','cart','bag','bag'],['product','direct','cart','bag'],['bag'],['product']];
  const events=paths.flatMap((path,id)=>path.map((stage,i)=>({time:time+i,id,stage})));
  const d=summarize(events.reverse(),days('today',time),{until:time,rows:[]});
  assert.equal(d.unique.checkout,4);
  assert.deepEqual(d.overview,{ordered:3,directOnly:1,bagOnly:2,both:1});
  assert.equal(d.counts.direct+d.counts.bag,7);
});
