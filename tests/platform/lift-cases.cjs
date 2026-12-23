'use strict';
const {fetchOfficial}=require('../../lib/michigan-ski/official-reports');
const {evaluate}=require('../../public/assets/michigan-ski-window');
const at=t=>Date.parse('2026-12-20T'+t+'Z');
const cell=(label,value)=>'<div class="conditions-cell cell-0">'+label+'</div>'+
  '<div class="conditions-cell cell-1">'+value+'</div>';
const icon='<i class="fas fa-check open-icon"></i>';
// Synthetic layout, date and hours. Do not embed entire operator pages.
const bulletin=cell('Date:','12/20/26')+cell('Base Depth:','18 in')+cell('Lifts Open:','2')+
  cell('Number of Runs Open:','4')+cell('Night Skiing:','Delayed Opening')+
  cell('Comments:','The Green and Purple Chairlifts will run from 9 a.m. to 4:30 p.m.')+
  cell('Green Lift',icon)+cell('Purple Lift',icon);
function report(html=bulletin,checked=at('19:20')){
  return fetchOfficial('nubs-nob',async url=>({ok:true,url,text:async()=>html}),checked);
}
async function replay({arrival,html,now=at('19:30')}){
  const result=evaluate(await report(html),now,{arrival});
  return [result.status,result.available??null];
}
function register(check){
  check('ski-visit@1','two hours exactly',{arrival:'14:30'},replay,['fits',120]);
  check('ski-visit@1','one minute too late',{arrival:'14:31'},replay,['short',119]);
  check('ski-visit@1','wind hold overrides hours',{html:bulletin.replace('p.m.','p.m. Wind hold.')},replay,['unknown',null]);
  check('ski-visit@1','check expired',{now:at('20:20')},replay,['expired',null]);
}
module.exports={at,bulletin,cell,report,register};
