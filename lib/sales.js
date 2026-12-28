// The report role can only select the offer's daily aggregates.
async function sales(dates,connection=process.env.TRIO_REPORT_URL,request=fetch){
  try {
    const {hostname}=new URL(connection);
    if(!hostname.endsWith('.neon.tech'))throw Error();
    const res=await request('https://'+hostname+'/sql',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
      headers:{'Content-Type':'application/json','Neon-Connection-String':connection},
      body:JSON.stringify({
        query:`SELECT stores,ready,currency,sum(orders) AS orders,sum(revenue) AS revenue,sum(priced) AS priced
               FROM (SELECT stores,ready FROM trio_metrics.daily LIMIT 1) status
               LEFT JOIN (SELECT currency,orders,revenue,priced FROM trio_metrics.daily WHERE day BETWEEN $1::date AND $2::date) period ON true
               GROUP BY stores,ready,currency ORDER BY currency`,
        params:[dates[0],dates.at(-1)]
      })
    });
    if(!res.ok)throw Error();
    const {rows}=await res.json();
    if(+rows[0].stores!==1)return {status:+rows[0].stores?'ambiguous':'missing'};
    if(+rows[0].ready!==1)return {status:'inactive'};
    const totals=rows.filter(r=>+r.orders>0).map(r=>({
      currency:/^[A-Z]{3}$/.test(r.currency)?r.currency:null,
      orders:+r.orders,revenue:+r.priced===+r.orders && r.revenue!=null?Number(r.revenue):null
    }));
    return {status:'ready',orders:totals.reduce((n,r)=>n+r.orders,0),totals};
  }catch{return {status:'unavailable'};}
}
module.exports={sales};
