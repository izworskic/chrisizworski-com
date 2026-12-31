// Render offline HTML layouts for static X cards. This is a publishing utility,
// not part of the visitor request or deploy. Supply playwright and Chromium,
// a JSON map of source URLs to local originals and DM Sans on the host.
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const cards = require('../config/x-cards.json');
const dest = path.resolve(__dirname,'../public/assets/x-cards');
const sources = JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const template = `<!doctype html><html lang="en"><meta charset="utf-8">
<style>
*{box-sizing:border-box}body{margin:0;width:1200px;height:630px;font-family:"DM Sans",sans-serif;color:white;background:#092b36}
main{height:508px;overflow:hidden;position:relative;display:grid;align-items:center;background:linear-gradient(135deg,#0c4049,#082733)}
img{width:1200px;height:508px;object-fit:contain;display:block}img:not([src]){display:none}
article{position:relative;padding:0 74px;z-index:1}
small{font-weight:700;font-size:23px;letter-spacing:5px;color:#f2c275}
h1{font-size:83px;line-height:1.06;letter-spacing:-2.2px;max-width:1010px;margin:26px 0 0;text-wrap:balance}
aside{position:absolute;right:-510px;bottom:-700px;transform:rotate(32deg)}
i{position:absolute;inset:0;border:2px solid #83d7ce48;border-radius:48% 38% 35% 52%}
footer{height:122px;background:#08242e;border-top:4px solid #e9b565;display:flex;align-items:center;padding:0 56px 6px;gap:25px}
b{font-size:52px;line-height:1.05;letter-spacing:-1px}
span{margin-left:auto;font-size:29px;letter-spacing:.3px;color:#c2dee0}
</style>
<main><aside></aside><article><small>CHRISIZWORSKI.COM</small><h1></h1></article><img alt=""></main>
<footer><svg width="64" height="56" viewBox="0 0 64 56" fill="none" stroke-linecap="round" stroke-width="4">
<path d="M16 26a16 16 0 0 1 32 0M5 26h54" stroke="#f0bc71"/>
<path d="M5 36q7-5 14 0t14 0t14 0t13 0M13 46q7-5 14 0t14 0t12 0" stroke="#85d4ce"/></svg>
<b>Chris Izworski</b><span></span></footer></html>`;
(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const page = await browser.newPage({viewport:{width:1200,height:630}});
    await page.setContent(template);
    const filter = process.argv[3] ? new RegExp(process.argv[3]) : null;
    fs.mkdirSync(dest,{recursive:true});
    for(const [id,{source,title}] of Object.entries(cards)){
      if(filter && !filter.test(id))continue;
      if(!/^[a-z0-9-]+$/.test(id))throw Error(id);
      const data = source && fs.readFileSync(sources[source]);
      const uri = data && 'data:image/'+(data[0]===137?'png':data[0]===82?'webp':data[0]===255?'jpeg':'svg+xml')+';base64,'+data.toString('base64');
      await page.evaluate(async ({uri,title})=>{
        const el = s => document.querySelector(s);
        const article=el('article'), img=el('img'), lines=el('aside');
        article.hidden = lines.hidden = Boolean(uri);
        el('span').textContent = uri ? 'chrisizworski.com' : '';
        if(uri){
          img.src = uri;
          await img.decode();
        } else {
          img.removeAttribute('src');
          if(!lines.childElementCount) for(let j=0;j<33;j++){
            const i=document.createElement('i');
            i.style.inset=(-900+j*20)+'px';
            i.style.transform='rotate('+j*1.7+'deg)';
            lines.appendChild(i);
          }
          const h=el('h1');
          h.textContent=title;
          let size=83;
          h.style.fontSize=size+'px';
          while((article.offsetHeight>422||h.scrollWidth>1012)&&size>45)h.style.fontSize=(--size)+'px';
          if(article.offsetHeight>422||h.scrollWidth>1012)throw Error(title);
        }
        await document.fonts.ready;
        if(el('b').getBoundingClientRect().bottom>605 || el('footer').scrollWidth>1200)throw Error('Footer overflow');
      },{uri,title});
      await page.screenshot({path:path.join(dest,id+'-chris-izworski.jpg'),type:'jpeg',quality:87});
      console.log(id);
    }
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
