// Optional authoring utility. Run at repo root with Playwright available.
// The static preview is a dated solar calculation. No live forecast baked in.
const {chromium}=require('playwright');
const {writeFileSync}=require('node:fs');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  try {
    const page=await browser.newPage();
    await page.addScriptTag({path:'public/assets/tool-share-v1.js'});
    await page.addScriptTag({path:'public/assets/daylight-core.js'});
    const data=await page.evaluate(()=>{
      const lat=44.76,lon=-85.6,tz='America/Detroit';
      const day=DaylightCore.riseSet('2026-12-17',lat,lon,tz);
      const time=t=>new Date(t).toLocaleTimeString('en-US',{timeZone:tz,hour:'numeric',minute:'2-digit'});
      const m=Math.round(day.length/60000);
      return ToolShareV1.card({
        label:'MY WINTER     /     SNOW & DAYLIGHT',
        title:'Traverse City, MI',
        answer:Math.floor(m/60)+'h '+m%60+'m of daylight',
        detail:'Sunrise '+time(day.rise)+'    ·    Sunset '+time(day.set),
        dated:'Example report    /    December 17, 2026',
        paint(c,w,h){
          const g=c.createLinearGradient(0,0,w,h);
          g.addColorStop(0,'#0c2439');g.addColorStop(.65,'#173c57');g.addColorStop(1,'#477990');
          c.fillStyle=g;c.fillRect(0,0,w,h);
          const step=m/1440*2*Math.PI;
          c.lineWidth=30;c.strokeStyle='#24475d';c.beginPath();c.arc(950,310,158,0,2*Math.PI);c.stroke();
          c.strokeStyle='#ffda93';c.beginPath();c.arc(950,310,158,-Math.PI/2-step/2,-Math.PI/2+step/2);c.stroke();
          c.fillStyle='#ffda93';c.beginPath();c.arc(950,300,69,0,2*Math.PI);c.fill();
          for(let y=310;y<380;y+=13){c.fillStyle='#22455b';c.fillRect(880,y,140,6);}
        }
      }).toDataURL('image/jpeg',.91);
    });
    writeFileSync('public/assets/my-winter-social.jpg',Buffer.from(data.split(',')[1],'base64'));
  } finally {await browser.close();}
})();
