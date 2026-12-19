'use strict';
// Synthetic comparison of the answers presented. It does not measure a human's
// ability to combine operator pages and do time arithmetic independently.
const {compare}=require('./decision-value.cjs');
async function benchmark() {
  const {matchLots,returnPlan}=await import('../public/assets/munising-trails.mjs');
  // Give the operator pages credit for every documented lot. No site-specific
  // sources inspected calculate the group's two returns against its departure.
  const tasks=[
    ['park','classic','shoe','none','lot','12:00','east+lodge','east+lodge'],
    ['skate','skate','shoe','none','lot','12:00','lodge','lodge'],
    ['bike','skate','bike','none','lot','12:00','upper','upper'],
    ['fit','classic','shoe','none','return','12:00','east+lodge/695/25','manual'],
    ['late','classic','shoe','none','return','11:30','east+lodge/695/-5','manual'],
    ['alternate','classic','shoe','east','return','12:00','lodge/695/25','manual'],
    ['unsuitable','skate','shoe','lodge','return','12:00','check access','check access'],
    ['no-deadline','classic','shoe','none','return','','check times','check times']
  ];
  return compare(tasks.map(([id,ski,partner,exclude,task,leave,expected,operator])=>{
    const names=matchLots(ski,partner,[exclude]).map(l=>l.id).join('+');
    const plan=returnPlan('10:00',leave,70,95);
    const candidate=!names?'check access':task==='lot'?names:plan.issue?'check times':
      [names,plan.back,plan.slack].join('/');
    return {id,kind:expected.startsWith('check')?'uncertain':'choice',
      signals:{ski,partner,exclude,task,leave:leave||'missing'},baseline:{operator},
      candidate,expected};
  }));
}
module.exports={benchmark};
if(require.main===module) benchmark().then(result=>{
  console.log(JSON.stringify(result,null,2));
  if(result.errors.length||result.missing.length) process.exitCode=1;
});
