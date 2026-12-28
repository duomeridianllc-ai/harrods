const cache=new Map();
const fields='spend,impressions,reach,frequency,inline_link_clicks,cpm';
function metrics(row={}){
  const spend=Number(row.spend||0), impressions=Number(row.impressions||0);
  const clicks=Number(row.inline_link_clicks||0);
  return {spend,impressions,clicks,reach:Number(row.reach||0),
    frequency:row.frequency?Number(row.frequency):null,
    cpm:impressions?1000*spend/impressions:null,
    ctr:impressions?clicks/impressions:null,cpc:clicks?spend/clicks:null};
}
async function report(dates,env=process.env,request=fetch){
  const account=env.META_AD_ACCOUNT_ID, business=env.META_BUSINESS_ID;
  if(!/^\d+$/.test(account)||!/^\d+$/.test(business))return {status:'setup'};
  const base={account:account.slice(-4),business:business.slice(-4)};
  const token=env.META_ADS_TOKEN?.trim();
  if(!token)return {...base,status:'pending'};
  const key=[account,business,dates.length===7?'week':dates[0]].join('/');
  const now=Date.now();
  const saved=cache.get(key);
  if(saved && now-saved.now<300000 && saved.range===dates.join())return saved;
  const signal=AbortSignal.timeout(10000);
  async function get(path,params){
    const url=new URL('https://graph.facebook.com/v24.0/act_'+account+path);
    url.search=new URLSearchParams(params);
    const response=await request(url,{headers:{Authorization:'Bearer '+token},signal,redirect:'error'});
    const json=await response.json();
    if(!response.ok||json.error)throw new Error([10,190,200].includes(json.error?.code)?'auth':'unavailable');
    return json;
  }
  try{
    const params={time_range:JSON.stringify({since:dates[0],until:dates.at(-1)}),fields};
    async function campaigns(){
      const rows=[];
      let after;
      do {
        const page=await get('/insights',{...params,level:'campaign',fields:'campaign_id,campaign_name,'+fields,limit:200,...(after?{after}:{})});
        for(const row of page.data)rows.push({name:row.campaign_name,id:row.campaign_id,...metrics(row)});
        after=page.paging?.next && page.paging.cursors?.after;
        if(page.paging?.next && (!after||rows.length>=2000))throw Error();
      }while(after);
      return rows.sort((a,b)=>b.spend-a.spend);
    }
    const [info,total,rows]=await Promise.all([
      get('',{fields:'currency,timezone_name'}),
      get('/insights',{...params,level:'account'}),campaigns()
    ]);
    if(!/^[A-Z]{3}$/.test(info.currency)||!Array.isArray(total.data))throw Error();
    const result={...base,status:'ready',currency:info.currency,zone:info.timezone_name,
      total:metrics(total.data[0]),campaigns:rows,now,range:dates.join()};
    for(const [id,entry] of cache)if(now-entry.now>=300000)cache.delete(id);
    cache.set(key,result);
    return result;
  }catch(e){return {...base,status:e.message==='auth'?'auth':'unavailable'};}
}
module.exports={report};
