function send(res,payload,status){
  const code=status||200;
  res.status(code);
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Robots-Tag','noindex, nofollow');
  res.json(payload);
}
function queryValue(value){return Array.isArray(value)?String(value[0]||'').trim():String(value||'').trim();}

module.exports=async function(req,res){
  if(req.method!=='GET')return send(res,{error:'Method not allowed'},405);
  try{
    const {getRouteBreakOptions,runRouteBreakCheck,ROUTE_BREAK_STALE_DAYS}=await import('../lib/snowmobile/route-breaks.mjs');
    const region=queryValue(req.query?.region);
    const town=queryValue(req.query?.town);
    const mode=queryValue(req.query?.mode);
    if(mode==='options'){
      const options=getRouteBreakOptions(region,town);
      return send(res,{
        region:region||null,
        town:town||null,
        options,
        freshnessThresholdDays:ROUTE_BREAK_STALE_DAYS,
        message:options.length?null:'This town/region does not yet have a verified corridor-level DNR match. No closure conclusion is being made.'
      });
    }
    const corridorId=queryValue(req.query?.corridor);
    const result=await runRouteBreakCheck({region,town,corridorId});
    return send(res,result);
  }catch(error){
    return send(res,{
      verdict:'UNVERIFIED',
      label:'UNVERIFIED — NO CURRENT VERDICT',
      region:queryValue(req.query?.region)||null,
      town:queryValue(req.query?.town)||null,
      message:'The route-break checker could not verify current Michigan DNR evidence: '+String(error?.message||error),
      caveat:'Missing, failed, undated or stale DNR evidence is not treated as an absence of closures.'
    });
  }
};
