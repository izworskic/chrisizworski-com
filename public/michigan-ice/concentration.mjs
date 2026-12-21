// Table 1 of SIGRID-3 Appendix E. The Great Lakes KMZ uses CT00 for
// water. CT92 describes concentration only. It says nothing about motion.
const intervals={
  '00':[0,0],'98':[0,0],'01':[0,1],
  '10':[1,1],'20':[2,2],'30':[3,3],'40':[4,4],'50':[5,5],
  '60':[6,6],'70':[7,7],'80':[8,8],'90':[9,9],'92':[10,10],
  '12':[1,2],'13':[1,3],'23':[2,3],'24':[2,4],'34':[3,4],'35':[3,5],
  '45':[4,5],'46':[4,6],'56':[5,6],'57':[5,7],'67':[6,7],'68':[6,8],
  '78':[7,8],'79':[7,9],'81':[8,10],'89':[8,9],'91':[9,10]
};
const classes=['ice-free water','less than 1/10 ice','1/10–3/10 ice',
  '4/10–6/10 ice','7/10–8/10 ice','9/10–10/10 ice','10/10 ice'];
// Preserve each reported interval even if it spans two display bands.
const names=new Map(Object.entries(intervals).map(([code,[a,b]])=>{
  const band=x=>x===0?0:x<=3?2:x<=6?3:x<=8?4:5;
  const rank=code==='01'?1:code==='92'?6:band(a);
  const label=a&&band(a)!==band(b)?a+'/10–'+b+'/10 ice':classes[rank];
  return [code,{label,rank,low:a,high:b}];
}));
const order=Array.from(new Set([...names.values()].sort((a,b)=>a.rank-b.rank||a.low-b.low||a.high-b.high).map(c=>c.label)));
export const chartLabels=order;
export function concentration(code){
  const key=(typeof code==='string'||Number.isInteger(code))&&/^\d{1,2}$/.test(code)?String(code).padStart(2,'0'):'';
  const c=names.get(key);
  return c?{...c,code:key,rank:order.indexOf(c.label)}:{rank:null,label:'concentration unknown'};
}
