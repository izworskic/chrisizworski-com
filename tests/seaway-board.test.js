'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {compare}=require('../public/assets/seaway-board');
const locks=require('../data/seaway/places.json').locks;

test('Massena hours compare local wall time, include holiday Mondays at both ends of summer and flag exceptions',()=>{
  for(const date of ['2026-05-25','2026-05-26','2026-09-07','2027-05-31','2027-09-06','2026-12-16']){
    assert.match(compare(date,'09:00'),/Within regular.*holiday/);
    assert.match(compare(date,'16:59'),/Within regular.*after closing/);
    assert.match(compare(date,'08:59'),/Before/);
    assert.match(compare(date,'17:00'),/closing/);
  }
  for(const date of ['2026-05-19','2026-09-08','2026-12-14','2027-05-24','2027-09-07']){
    assert.match(compare(date,'13:00'),/Outside regular/);
  }
  for(const [date,time] of [['',''],['2026-02-29','09:00'],['2026-12-16','24:00'],['2026-12-16','9:30']]){
    assert.match(compare(date,time),/Choose/);
  }
});
for(const slug of ['st-lawrence-seaway','eisenhower-lock']){
  test(slug+' pairs every lock with its operator list and keeps the checkpoint estimate separate',()=>{
    const html=readFileSync('public/'+slug+'/index.html','utf8');
    const board=html.slice(html.indexOf('id="river-board"'),html.indexOf('id="ship-watch"'));
    assert.match(board,new RegExp('data-detail="'+(slug==='eisenhower-lock')+'"'));
    assert.deepEqual([...board.matchAll(/data-list="([^"]+)"/g)].map(m=>m[1]),locks.map(l=>l.id));
    const ids=[2305,2950,3730,3775,4690,4765,5260];
    locks.forEach((l,i)=>{
      const href='href="https://seaway-greatlakes.com/vessel-transit/order-of-turn?LocationId='+ids[i]+'"';
      assert.ok(board.includes('data-list="'+l.id+'" '+href));
      const card=board.split('data-chamber="'+l.id+'"')[1].split('</article>')[0];
      assert.ok(card.includes(href));
      assert.equal(card.includes('data-shore='),Boolean(l.viewpoint));
    });
    assert.match(board,/Variable lift/);
    assert.match(board,/The lock list and a vessel’s next checkpoint/);
    assert.doesNotMatch(html,/Read (?:<strong>)?Next Loc|Morning replay|First listed ship|Design preview/);
    assert.doesNotMatch(readFileSync('public/assets/seaway-board.js','utf8'),/fetch\(|localStorage|gtag\(|innerHTML/);
  });
}
