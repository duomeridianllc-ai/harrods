const day = time => new Date(time - 3 * 3600000).toISOString().slice(0,10);
const hour = time => new Date(time - 3 * 3600000).getUTCHours();
function days(period,now){
  const length=period==='week'?7:1;
  return Array.from({length},(_,i)=>day(now-86400000*(period==='yesterday'?1:length-i-1)));
}
function summarize(events,dates,history){
  const counts={journal:0,story:0,product:0,cart:0,direct:0,bag:0};
  const series=Array.from({length:dates.length===1?24:7},()=>({...counts}));
  let historical=0, last=null;
  for(const [time,journal,story,product] of history.rows){
    if(!dates.includes(day(time)))continue;
    const bin=series[dates.length===1?hour(time):dates.indexOf(day(time))];
    for(const [key,value] of Object.entries({journal,story,product})){
      bin[key]+=value; counts[key]+=value; historical+=value;
    }
  }
  const journey={visits:0,product:0,cart:0,bag:0,direct:0};
  const overview={ordered:0,directOnly:0,bagOnly:0,both:0};
  const paths=new Map();
  const sessions=new Map();
  const byStage=Object.fromEntries(['journal','story','product','cart','checkout'].map(key=>[key,{}]));
  const activity=[];
  let lastCountry=null;
  for(const {time,stage,id,country} of [...events].sort((a,b)=>a.time-b.time)){
    const index=dates.indexOf(day(time));
    if(index<0 || time<history.until || !Object.hasOwn(counts,stage))continue;
    // Count each ordered milestone once per tab, including direct product entries.
    if(!paths.has(id))paths.set(id,new Set());
    const path=paths.get(id);
    function mark(key){
      if(!path.has(key)){path.add(key);journey[key]++;}
    }
    if(['journal','story','product'].includes(stage))mark('visits');
    if(stage==='product')mark('product');
    if(path.has('product') && (stage==='cart'||stage==='direct'))mark(stage);
    if(path.has('cart') && stage==='bag')mark('bag');
    if(path.has('product') && !path.has('checkout') && (stage==='direct'||stage==='bag')){
      path.add('checkout');
      overview.ordered++;
    }
    counts[stage]++;
    series[dates.length===1?hour(time):index][stage]++;
    const key=stage==='direct'||stage==='bag'?'checkout':stage;
    const code=/^[A-Z]{2}$/.test(country)?country:'XX';
    byStage[key][code]=(byStage[key][code]||0)+1;
    activity.push({time,stage,country:code});
    if(stage==='product' && time>last){
      last=time;
      lastCountry=code;
    }
    if(!sessions.has(id))sessions.set(id,new Set());
    sessions.get(id).add(stage);
  }
  const unique={journal:0,story:0,product:0,cart:0,checkout:0};
  let reached=0, converted=0;
  for(const stages of sessions.values()){
    const direct=stages.has('direct'),bag=stages.has('bag');
    if(direct||bag){
      stages.add('checkout');
      overview[direct&&bag?'both':direct?'directOnly':'bagOnly']++;
    }
    for(const key in unique) if(stages.has(key))unique[key]++;
    if(stages.has('product') && stages.has('journal'))reached++;
    if(stages.has('product') && stages.has('checkout'))converted++;
  }
  return {overview,journey,dates,counts,series,last,unique,reached,converted,historical,first:history.rows[0]?.[0] ?? history.until,since:history.until,
    countries:Object.entries(byStage.product).sort((a,b)=>b[1]-a[1]).slice(0,6),
    byStage,lastCountry,recent:activity.sort((a,b)=>b.time-a.time).slice(0,20)};
}
module.exports={day,days,summarize};
