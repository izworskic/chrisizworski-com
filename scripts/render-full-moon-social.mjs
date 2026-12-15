#!/usr/bin/env node
// Renders the /full-moon/ share image (1200x630) once, locally, from an HTML composition.
// No live values appear on it. Run by hand: node scripts/render-full-moon-social.mjs
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const {chromium} = require('playwright');

const html = `<!DOCTYPE html><html><head><style>
body{margin:0;width:1200px;height:630px;overflow:hidden;font-family:-apple-system,"Segoe UI",Roboto,Arial,sans-serif;
background:radial-gradient(ellipse at 78% 30%,#34447f 0,#1c2550 38%,#0c1128 78%);color:#fff;position:relative}
.star{position:absolute;width:2px;height:2px;border-radius:50%;background:#dfe4ff;opacity:.7}
.moon{position:absolute;right:120px;top:95px;width:400px;height:400px;border-radius:50%;
background:radial-gradient(circle at 42% 38%,#fffbe9 0,#f3e6b4 55%,#d9c88f 100%);box-shadow:0 0 90px 20px rgba(243,230,180,.35)}
.c{position:absolute;border-radius:48% 52% 45% 55%;background:rgba(150,135,90,.26);filter:blur(9px)}
.text{position:absolute;left:72px;top:92px;width:600px}
.k{font-size:26px;color:#b9c0e0;letter-spacing:.02em;margin:0 0 18px}
h1{font-size:76px;line-height:1.02;margin:0 0 26px;font-weight:800}
p.s{font-size:32px;line-height:1.3;color:#e3e7f8;margin:0}
.site{position:absolute;left:72px;bottom:46px;font-size:26px;color:#b9c0e0;font-weight:600}
.hz{position:absolute;left:0;right:0;bottom:0;height:70px;background:linear-gradient(transparent,#070a1c)}
</style></head><body>
${Array.from({length: 70}, (_, i) => `<i class="star" style="left:${(i * 173) % 1200}px;top:${(i * 97) % 560}px;opacity:${0.3 + ((i * 37) % 60) / 100}"></i>`).join('')}
<div class="moon"><i class="c" style="left:70px;top:95px;width:130px;height:95px"></i><i class="c" style="left:200px;top:70px;width:90px;height:110px"></i>
<i class="c" style="left:215px;top:195px;width:120px;height:80px"></i><i class="c" style="left:120px;top:230px;width:95px;height:70px"></i><i class="c" style="left:275px;top:290px;width:55px;height:45px"></i></div>
<div class="hz"></div>
<div class="text"><p class="k">FREE FOR ANY U.S. TOWN</p><h1>Full moon tonight: will you see it?</h1>
<p class="s">Moonrise, where to look, tonight's clouds and your town's clear-sky odds.</p></div>
<div class="site">chrisizworski.com/full-moon</div>
</body></html>`;

const browser = await chromium.launch({executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox']});
const page = await browser.newPage({viewport: {width: 1200, height: 630}});
await page.setContent(html);
await page.screenshot({path: 'public/assets/full-moon/full-moon-social.jpg', type: 'jpeg', quality: 86});
await browser.close();
