'use strict';
// Experiment D only: transform the frozen challenger in a local browser server.
// No new public route or engine change; preserve all IDs, evidence and actions.
const css=`
main{max-width:1320px;padding:22px 28px 45px}
.port-intro{border:0;padding:0 0 9px}
.port-intro .eyebrow{margin-bottom:4px}
h1{font-size:clamp(2rem,3.7vw,3.25rem);max-width:none;line-height:1.08;margin-bottom:5px}
.lede{font-size:1rem;line-height:1.35;margin-bottom:0}
.dual-watch{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:12px;border:1px solid #b9cccb;border-left:4px solid #174c54;background:#e8efed;padding:11px 14px;margin:9px 0 12px}
.dual-watch .eyebrow{font-size:.68rem;letter-spacing:.07em;margin:0 0 3px;color:#465f65}
.dual-watch h2{font-size:1.35rem;font-family:Georgia,serif;line-height:1.15;margin-bottom:4px}
#ais-answer{font-size:.88rem;line-height:1.4;margin:0}
.dual-watch .signal-actions{display:grid;grid-template-columns:1fr 1fr;min-width:0;gap:6px}
.dual-watch .signal-actions button,.dual-watch .signal-actions .action-link{font-size:.83rem;padding:6px 9px;min-height:44px;border-radius:4px}
.dual-watch .signal-actions #ais-refresh{grid-column:auto}
.dual-watch .dual-details{grid-column:1/-1;padding:0;border:0;margin:0}
.dual-details summary{min-height:44px;display:flex;align-items:center;font-size:.8rem;color:var(--green)}
.dual-details summary:before{content:'+';font-size:1rem;margin-right:8px}
.dual-details[open] summary:before{content:'−'}
.dual-details .report-summary{margin:4px 0 7px}.dual-details .report-summary dd{font-size:1.35rem}
.dual-details .report-summary dt{font-size:.73rem}
.dual-details .dual-source-links{display:flex;flex-wrap:wrap;gap:8px}
.dual-source-links .action-link{font-size:.85rem;min-height:44px}
.atlas-heading{padding:3px 0 0;gap:8px}
.atlas-heading h2{font-size:1.7rem}
.choice{margin:8px 0;gap:9px}.choice button{padding:8px 12px;gap:2px}
.choice strong{font-size:1.4rem}
.map-controls{margin:0 0 8px;gap:6px}
.atlas{grid-template-columns:minmax(0,2.2fr) minmax(250px,1fr);gap:17px}
#harbor-map{height:clamp(390px,49vh,520px)}
#place-detail{padding:12px 14px}#place-detail h3{font-size:1.4rem}
#place-detail p{margin-bottom:5px;font-size:.91rem}
#place-detail>p:first-child{font-size:.7rem}
#place-detail .action-link{font-size:.86rem;padding:7px 9px}
.visit-note{margin:7px 0 12px}
.dual-photo{margin:18px 0 0;border-top:1px solid var(--line);padding:12px 0;display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);align-items:center;gap:18px;background:none}
.dual-photo img{display:none;max-height:225px;width:100%;height:auto;aspect-ratio:auto;object-fit:contain;background:#e9dfcc}
.dual-photo[data-media='loaded'] img{display:block}
.dual-photo:not([data-media='loaded']){grid-template-columns:1fr;gap:0}
.dual-photo figcaption{font-size:.83rem;line-height:1.45;padding:0}
.dual-photo figcaption strong{display:block;font-family:Georgia,serif;font-size:1.45rem;font-weight:normal;color:var(--ink);margin-bottom:4px}
.dual-photo .media-note{display:block;color:var(--muted);margin:5px 0}
.dual-photo[data-media='loaded'] .media-note{display:none}
.watch-heading{margin-top:20px;padding-top:12px}
.ships{padding-top:9px}
@media(max-width:740px){
 main{padding:10px 13px 32px}
 header{padding-block:10px}
 h1{font-size:clamp(1.9rem,7vw,2.5rem);line-height:1.03}
 .port-intro{padding-bottom:5px}.port-intro .eyebrow{font-size:.62rem}
 .lede{font-size:.84rem;line-height:1.3}
 .dual-watch{padding:8px 10px;gap:5px;grid-template-columns:1fr;margin:6px 0 8px}
 .dual-watch h2{font-size:1.14rem}.dual-watch .eyebrow{font-size:.62rem}
 #ais-answer{font-size:.79rem;line-height:1.35}
 .dual-watch .signal-actions{grid-template-columns:1fr 1fr;gap:5px}
 .dual-watch .signal-actions button,.dual-watch .signal-actions .action-link{font-size:.78rem;padding:5px}
 .dual-details summary{font-size:.76rem}
 .atlas-heading{gap:2px}.atlas-heading h2{font-size:1.38rem}.atlas-heading p{font-size:.78rem}
 .choice{margin:6px 0;gap:6px}.choice button{padding:7px;gap:2px}
 .choice strong{font-size:1.07rem}.choice small{font-size:.72rem}.choice span{font-size:.58rem}
 .map-controls{margin-bottom:6px;gap:5px}.map-controls button{padding:5px 7px;font-size:.77rem}
 .atlas{grid-template-columns:1fr;gap:9px}
 #harbor-map{height:clamp(300px,38vh,360px)}
 .dual-photo{grid-template-columns:1fr;margin-top:12px;gap:8px}
 .dual-photo img{max-height:205px}.dual-photo figcaption strong{font-size:1.2rem}
}
`;
function dualTask(html){
 const pull=(re,label)=>{const m=html.match(re);if(!m)throw Error('frozen challenger missing '+label);html=html.replace(m[0],'');return m[0]};
 const signal=pull(/<section class="signal"[\s\S]*?<\/section>/,'signal');
 const counts=signal.match(/<dl class="report-summary"[\s\S]*?<\/dl>/)?.[0];
 const status=signal.match(/<p id="ais-status"[\s\S]*?<\/p>/)?.[0];
 const credit=signal.match(/<p id="ais-credit"[\s\S]*?<\/p>/)?.[0];
 const passage=signal.match(/<a class="action-link" href="https:\/\/ais\.boatnerd\.com[\s\S]*?<\/a>/)?.[0];
 const weather=signal.match(/<a class="action-link" href="https:\/\/marine\.weather\.gov[\s\S]*?<\/a>/)?.[0];
 if(![counts,status,credit,passage,weather].every(Boolean))throw Error('missing original evidence elements');
 let compact=signal.replace(counts,'').replace(status,'').replace(credit,'').replace(passage,'').replace(weather,'')
 .replace('class="signal"','class="signal dual-watch"')
 .replace('PORT CALCITE / VESSEL OBSERVATIONS','SHIP WATCH · RECENT OBSERVATIONS')
 .replace('</div></section>','<a class="action-link" href="#vessel-watch">Vessel details ↓</a></div><details class="dual-details"><summary>Report counts, source &amp; forecast</summary>'+counts+status+credit+'<div class="dual-source-links">'+passage+weather+'</div></details></section>');
 const photo=pull(/<figure class="quarry-photo"[\s\S]*?<\/figure>/,'photo').replace('class="quarry-photo"','class="quarry-photo dual-photo" data-media="pending"').replace('loading="lazy"','loading="eager"').replace('<figcaption>','<figcaption><strong>The limestone landscape</strong><span class="media-note">Historical photograph: <a href="https://commons.wikimedia.org/wiki/File:Michigan_Limestone_and_Chemical_quarry.jpg">view original</a>.</span>');
 html=html.replace(/<a class="port-jump"[\s\S]*?<\/a>/,'').replace('Where limestone meets Lake Huron. Explore Port Calcite, find the best public viewpoint for your visit, and follow recent freighter reports.','Check recent ship reports and choose the best public overlook for your visit.');
 html=html.replace('<section class="view-section"',compact+'<section class="view-section"').replace('Two public overlooks, two very different views.','Choose the harbor for ships or the quarry for limestone.');
 html=html.replace('<section class="story">',photo+'<section class="story">');
 html=html.replace('</head>','<style>'+css+'</style></head>');
 // Event handlers are bound before deferred watch scripts; do not mask source errors.
 html=html.replace('</body>', '<script>(function(){const f=document.querySelector(".dual-photo"),i=f.querySelector("img");function show(){f.dataset.media=i.naturalWidth>0?"loaded":"unavailable";}i.addEventListener("load",show);i.addEventListener("error",show);if(i.complete)show();})();</script></body>');
 return html;
}
module.exports={dualTask};
