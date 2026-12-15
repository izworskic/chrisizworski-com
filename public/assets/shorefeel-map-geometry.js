(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory();
 else root.ShoreMapGeometry=factory();
})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 // Greedy screen-space packing. Keep the first actual beach as the marker
 // anchor: moving to a centroid can reintroduce overlap between groups.
 // A grid of neighboring cells avoids quadratic work at wide zooms.
 function cluster(points,spacing=68){
  const buckets=new Map(),groups=[];
  for(const p of points){
   if(!Number.isFinite(p.x)||!Number.isFinite(p.y))continue;
   const x=Math.floor(p.x/spacing),y=Math.floor(p.y/spacing);
   let closest=null,best=spacing*spacing;
   for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++){
    for(const g of buckets.get(i+':'+j)||[]){
     const d=(p.x-g.x)**2+(p.y-g.y)**2;
     if(d<best){best=d;closest=g;}
    }
   }
   if(closest){closest.members.push(p);continue;}
   const group={x:p.x,y:p.y,anchor:p,members:[p]};
   const key=x+':'+y;if(!buckets.has(key))buckets.set(key,[]);
   buckets.get(key).push(group);groups.push(group);
  }
  return groups;
 }
 function temperature(row,now=Date.now()){
  const validAt=Date.parse(row?.validAt||''),validUntil=Date.parse(row?.validUntil||'');
  const status=row?.status;
  if(!row||!['forecast-based','upcoming'].includes(status)||!Number.isFinite(row.feelsLikeF)||
    !Number.isFinite(validAt)||!Number.isFinite(validUntil)||validAt>=validUntil||
    (status==='forecast-based'&&validAt>now)||validUntil<=now)return null;
  return row.feelsLikeF;
 }
 return {cluster,temperature};
});
