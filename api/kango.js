const {receive}=require('../lib/trio-hook');
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST')return res.status(405).end();
  if(!req.headers['x-kango-signature'])return res.status(401).end();
  try{
    // Read the original bytes before accessing Vercel's lazy JSON parser.
    const chunks=[];
    let size=0;
    for await(const chunk of req){
      size+=chunk.length;
      if(size>524288)return res.status(413).end();
      chunks.push(Buffer.from(chunk));
    }
    const code=await receive(Buffer.concat(chunks),req.headers);
    return res.status(code).end();
  }catch{return res.status(503).end();}
};
