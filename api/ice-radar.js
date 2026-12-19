// Use the same Node runtime as the NOAA satellite reader. Concurrent
// requests for all nine waters can share one upstream catalog lookup.
let pending;
module.exports=async function radar(req,res){
  res.setHeader('X-Robots-Tag','noindex');
  if(req.method!=='GET'){
    res.setHeader('Allow','GET');
    return res.status(405).json({});
  }
  const {michiganIceClock}=await import('../lib/michigan-ice/season.mjs');
  const now=Date.now();
  let packet={checked:now,scenes:[]},ttl=300;
  if(michiganIceClock(new Date(now)).active){
    pending??=import('../public/michigan-ice/radar-core.mjs')
      .then(({searchRadar})=>searchRadar(now))
      .catch(error=>{
        console.warn('Ice radar catalog',/^STAC status \d{3}$/.test(error.message)?error.message:error.name);
        return {unavailable:true};
      }).finally(()=>{pending=null});
    packet=await pending;
    ttl=packet.unavailable?90:packet.scenes.length?1200:120;
  }
  res.setHeader('Cache-Control','public, max-age=0, must-revalidate');
  res.setHeader('Vercel-CDN-Cache-Control','public, s-maxage='+ttl);
  return res.status(200).json(packet);
}
