const {get,put}=require('@vercel/blob');
const {days}=require('./funnel');
const path=day=>'trio/approved/'+day+'.json';

async function readTotals(dates,read=get,orders){
  let automatic=0;
  const values=await Promise.all(dates.map(async day=>{
    const file=await read(path(day),{access:'private',useCache:false});
    const value=file?await new Response(file.stream).json():null;
    const count=typeof value==='number'?value:value?.count;
    const cutoff=value?.until??file?.blob?.uploadedAt?.getTime()??0;
    const added=orders?(await orders(day)).filter(t=>t>cutoff).length:0;
    automatic+=added;
    if(!file)return added||null;
    if(!Number.isSafeInteger(count)||count<0)throw Error('Invalid count');
    return count+added;
  }));
  const recorded=values.filter(v=>v!==null);
  return {...(orders?{automatic,recordedDates:dates.filter((_,i)=>values[i]!==null)}:{}),recorded:recorded.length,total:recorded.length?recorded.reduce((a,b)=>a+b,0):null};
}
async function saveTotal(body,now,write=put){
  const {date,count}=body||{};
  if(!days('week',now).includes(date)||!Number.isInteger(count)||count<0||count>999999)return false;
  await write(path(date),JSON.stringify({count,until:now}),{access:'private',allowOverwrite:true,addRandomSuffix:false,contentType:'application/json'});
  return true;
}
module.exports={readTotals,saveTotal};
