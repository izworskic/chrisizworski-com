'use strict';
// Static illustrations of the two built-in examples. No code on the visitor's device.
const photos = require('../config/fieldbook-photos.json');
const site='https://chrisizworski.com';
const author={'@id':site+'/#person'};
const license='https://creativecommons.org/licenses/by-sa/4.0/';
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const time=t=>Date.parse(t+(t.includes('T')?'Z':'T00:00:00Z'))/60000;
const fmt=n=>String(Number(n.toFixed(2)));

function series(p) {
  const rows=[];
  const add=(label,value,group=0)=>rows.push({label,value,group});
  let title,unit='min';
  for (const [index,[label,inputs]] of p.examples.entries()) {
    const [a,b,c,d]=inputs.map(Number);
    const [start,end,first,last]=inputs.map(time);
    switch (p.mode) {
      case 'watch': case 'ferry':
        title=p.mode==='watch'?'Time before passage':'Time before check-in';add(label,b+c+d,index);break;
      case 'age':title='Age of report';add(label,end-start,index);break;
      case 'connect': title='Time before cutoff';add(label,end-start,index);break;
      case 'evening':title='Time until sunset';add(label,end-start,index);break;
      case 'interval':title='Hours in interval';unit='hr';add(label,(end-start)/60,index);break;
      case 'overlap':title='Time windows overlap';add(label,Math.max(0,Math.min(end,last)-Math.max(start,first)),index);break;
      case 'pace':title='Loop with stops';add(label,Math.ceil(60*a/b)+c,index);break;
      case 'stop':title='Round trip with stop';add(label,a+b+c,index);break;
      case 'tour':title='Daily driving distance';unit='mi';add(label,a/(b-c),index);break;
      case 'years':title='Years apart';unit='yr';add(label,Math.abs(a-b),index);break;
      case 'days':title='Calendar days apart';unit='days';add(label,(end-start)/1440,index);break;
      case 'sap':title='Gallons per tap';unit='gal';add(label,a/b,index);break;
      case 'deer':title='Sightings per hour';unit='/h';add(label+' · 1',60*a/b);add(label+' · 2',60*c/d,1);break;
      case 'drive':case 'border':
        title='Travel time';add(label+' · A',p.mode==='border'?a+b:a);add(label+' · B',p.mode==='border'?c+d:b,1);break;
      case 'snow':case 'depth':case 'odds':
        title={snow:'Snowfall',depth:'Snow on the ground',odds:'Paired estimates'}[p.mode];
        unit=p.mode==='odds'?'%':'in';add(label+' · 1',a);add(label+' · 2',b,1);break;
      default:throw Error('Unreviewed example '+p.slug);
    }
  }
  if(rows.some(r=>!Number.isFinite(r.value)||r.value<0))throw Error('Check the units '+p.slug);
  const max=unit==='%'?100:Math.max(...rows.map(r=>r.value));
  const alt='Example · '+title+'. '+rows.map(r=>r.label+', '+fmt(r.value)+(unit==='%'?'':' ')+unit).join('. ')+'.';
  return {title,unit,rows,max,alt};
}
function svg(p) {
  const {title,unit,rows,max,alt}=series(p);
  const text=(x,y,label,size,style='')=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" '+style+'>'+esc(label)+'</text>';
  const bars=rows.map(({label,value,group},i)=>{
    const y=rows.length===4?[225,369,560,704][i]:[288,559][i];
    const w=1248*value/max;const height=rows.length===4?49:88;
    return text(82,y,label,46)+text(1350,y,fmt(value)+(unit==='%'?'':' ')+unit,52,'text-anchor="end" font-weight="700"')+
    '<rect x="84" y="'+(y+24)+'" width="1248" height="'+height+'" rx="10" fill="#e3eae6"/>'+
    '<rect x="84" y="'+(y+24)+'" width="'+w+'" height="'+height+'" rx="10" fill="'+(group?'#b54a25':'#006861')+'"/>';
  }).join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 810" width="1440" height="810" role="img"><title>'+esc(alt)+'</title>'+
  '<rect width="1440" height="810" fill="#f9f8f1"/><g fill="#153737" font-family="DejaVu Sans,Arial,sans-serif">'+
  text(80,109,title,65,'font-weight="700"')+text(1350,99,'EXAMPLE',31,'text-anchor="end" letter-spacing="4" fill="#506862"')+
  '<path d="M84 148H1350" stroke="#b1c5ba" stroke-width="3"/>'+bars+'</g></svg>\n';
}
function visual(p) {
  const url=site+'/'+p.slug+'/planner/';
  const pic=photos[p.slug]||{kind:'chart',alt:series(p).alt,src:site+'/assets/fieldbook-figures/'+p.slug+'.svg',width:1440,height:810,
    tip:p.example,credit:'Worked example from the '+p.title+' by Chris Izworski'};
  const image={'@type':'ImageObject','@id':pic.existing||pic.src,contentUrl:pic.src,url:pic.source||pic.src,
    width:pic.width,height:pic.height,caption:pic.tip,creditText:pic.credit,encodingFormat:pic.src.endsWith('.svg')?'image/svg+xml':pic.src.endsWith('.webp')?'image/webp':'image/jpeg'};
  if(pic.kind==='photo')image.creator=author;
  if(pic.kind==='subject')image.about=author;
  if(pic.kind==='licensed')Object.assign(image,{license,creator:{'@type':'Person',name:'Acroterion'},isBasedOn:pic.source});
  if(pic.kind==='chart')image.isBasedOn=url+'#plans';
  const credit=pic.kind==='licensed'?'Photo by <a href="'+pic.source+'">Acroterion</a> · <a rel="license" href="'+license+'">CC BY-SA 4.0</a>':
    pic.kind==='chart'?'From the two original examples. Your entries above won’t change this chart.':
    '<a href="'+esc(pic.source)+'">'+esc(pic.credit)+'</a>';
  const cap=pic.kind==='chart'?credit:esc(pic.tip)+' '+credit+'.';
  const markup='<figure data-fieldbook-figure><a href="'+esc(pic.src)+'"><img src="'+esc(pic.src)+'" width="'+pic.width+'" height="'+pic.height+'" style="max-width:100%;height:auto" alt="'+esc(pic.alt)+'" loading="lazy" decoding="async"></a><figcaption>'+cap+'</figcaption></figure>';
  return {markup,image,pic};
}
module.exports={visual,svg,series};
if(require.main===module){
  const fs=require('node:fs'),path=require('node:path');
  for(const p of require('../config/fieldbook-planners.json')){
    if(photos[p.slug])continue;
    const file=path.join(__dirname,'../public/assets/fieldbook-figures',p.slug+'.svg');
    fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(file,svg(p));
  }
}
