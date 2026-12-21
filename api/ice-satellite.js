// One cached response covers every mapped water. A shore selection, date
// and report time stay in the browser. Only the server opens NOAA files.
let pending, cached, expires=0;
module.exports=async function satellite(req,res){
  res.setHeader('X-Robots-Tag','noindex');
  if(req.method!=='GET'){
    res.setHeader('Allow','GET');
    return res.status(405).json({scans:[]});
  }
  if(!cached||Date.now()>=expires){
    pending??=import('../lib/michigan-ice/goes-east.mjs')
      .then(({collect})=>collect())
      .catch(()=>({scans:[]}))
      .then(packet=>{
        cached=packet;
        expires=Date.now()+(cached.scans.length?600:90)*1000;
      }).finally(()=>{pending=null});
    await pending;
  }
  res.setHeader('Cache-Control','public, max-age=0, must-revalidate');
  res.setHeader('Vercel-CDN-Cache-Control','public, s-maxage='+Math.max(1,Math.floor((expires-Date.now())/1000)));
  return res.status(200).json(cached);
};
