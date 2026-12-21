'use strict';
// On-demand source check. No changes, booking requests or automatic publication.
// Pass a saved operator page (HTML, Markdown or text), or omit to check online.
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {season2027}=require('../public/assets/pictured-rocks-v5.js');
const source='https://picturedrocks.com/fares-schedule/';
const months={may:'05',jun:'06',jul:'07',aug:'08',sep:'09',oct:'10'};
const date=(m,d)=>'2027-'+months[m.toLowerCase().slice(0,3)]+'-'+d.padStart(2,'0');
function check(raw){
  const text=raw.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
    .replace(/<[^>]+>/g,' ').replace(/\[([^\]]+)\]\([^)]+\)/g,' $1 ')
    .replace(/&(?:amp|#38);/gi,'&').replace(/&(?:nbsp|#160);/gi,' ')
    .replace(/&(?:ndash|mdash|#8211|#8212);|[–—]/gi,'-').replace(/\s+/g,' ');
  const body=text.match(/2027 Pictured Rocks Cruise Schedule(.*?)Boat Amenities/i)?.[1];
  assert.ok(body,'Operator page changed. Review the year and timetable headings.');
  const labels=[...body.matchAll(/\b(May|June?|July?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?) (\d{1,2}) (?:-|&) (?:([a-z]+) )?(\d{1,2})\b/gi)];
  assert.equal(labels.length,season2027.rows.length,'Review date ranges or exceptions');
  for(const [i,h] of labels.entries()){
    const period=body.slice(h.index+h[0].length,labels[i+1]?.index);
    const slots=[...period.matchAll(/\b(\d{1,2})(?::(\d\d))?\s*(AM|PM)\b/gi)].map(([,hr,min,am])=>
      String((Number(hr)%12)+(am.toUpperCase()==='PM'?12:0)).padStart(2,'0')+':'+(min||'00'));
    const observed=[date(h[1],h[2]),date(h[3]||h[1],h[4]),slots.join(' ')];
    assert.deepEqual(observed,season2027.rows[i],'Review departures for '+h[0]);
  }
  for(const [label,amount] of [['Adults?',season2027.adultFare],['Children',season2027.childFare],['Infants?',season2027.infantFare]]){
    const fare=text.match(new RegExp(label+'[^.$]{0,70}[$]([0-9]+(?:[.][0-9]+)?)','i'));
    assert.ok(fare&&Number(fare[1])===amount,'Review '+label+' fare');
  }
  assert.match(text,/arrive at least 30\s*-\s*45 minutes/i);
  assert.match(text,/boarding begins 15 minutes/i);
  assert.match(text,/100 City Park Drive/i);
  return labels.length;
}
async function main(){
  const file=process.argv[2];
  if(file)return check(fs.readFileSync(file,'utf8'));
  const response=await fetch(source,{signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error('Could not check operator page. HTTP '+response.status);
  return check(await response.text());
}
if(require.main===module)main().then(n=>console.log(n+' date ranges, times, fares and arrival instructions match the operator page.')).catch(err=>{
  console.error('Review needed. '+err.message);process.exitCode=1;
});
module.exports={check};
