// One bounded lookup serves every Great Lakes water and every launch.
let pending;
module.exports=async function iceChange(req,res){
  res.setHeader('X-Robots-Tag','noindex');
  if(req.method!=='GET'){
    res.setHeader('Allow','GET');
    return res.status(405).json({});
  }
  pending??=import('../lib/michigan-ice/daily-charts.mjs')
    .then(({collect})=>collect())
    .catch(error=>{
      console.warn('Daily ice comparison unavailable',error.name);
      return null;
    }).finally(()=>{pending=null});
  const packet=await pending;
  res.setHeader('Cache-Control','public, max-age=0, must-revalidate');
  res.setHeader('Vercel-CDN-Cache-Control','public, s-maxage='+(packet?900:120));
  return res.status(200).json(packet||{unavailable:true});
};
