(()=>{
'use strict';
const n=document.getElementById('mini-map');
if(!n)return;
// With no script or during winter use the date-aware desk instead of routing the seasonal road.
const klt=document.querySelector('[data-klt-parking]');
if(klt){
 const month=Number(new Intl.DateTimeFormat('en-US',{month:'numeric',timeZone:'America/Detroit'}).format(new Date()));
 const mapped=encodeURIComponent(n.dataset.parkingLat+','+n.dataset.parkingLng);
 if(month>=5&&month<=10&&klt.dataset.kltParking==='https://www.google.com/maps/dir/?api=1&destination='+mapped){
  klt.href=klt.dataset.kltParking;
  klt.textContent='Directions to seasonal Land Trust parking · check Golf Course Road first';
 }
}
})();
