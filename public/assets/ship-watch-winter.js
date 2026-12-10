/* Ship watch winter handoff: date-driven status line, no network calls. */
(function(){
  'use strict';
  var parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Detroit',month:'numeric',day:'numeric'}).formatToParts(new Date());
  var m=Number(parts.find(function(p){return p.type==='month'}).value),d=Number(parts.find(function(p){return p.type==='day'}).value);
  var md=m*100+d;
  var status={
    soo:md>=1216&&md<=1231||md>=101&&md<=115?['final','Final weeks of the season: the Soo Locks are scheduled to close January 15 unless the Corps extends the season.']
      :md>=116&&md<=131?['winter','The Soo Locks\u2019 season was scheduled to end January 15, and the Corps sometimes extends it a few days. Freighters are heading into winter layup until the locks reopen, scheduled for March 25.']
      :md>=201&&md<=314?['winter','Winter layup now: most Great Lakes freighters are tied up until the Soo Locks reopen, scheduled for March 25.']
      :md>=315&&md<=324?['reopening','Reopening soon: the Soo Locks are scheduled to reopen March 25, and some years the Corps opens them a few days early. Watch the live map for the first ships of the season.']
      :['open','Shipping season is open. It runs until the Soo Locks close in mid-January.']
  };
  var blocks=document.querySelectorAll('[data-ship-winter]');
  for(var i=0;i<blocks.length;i++){
    var s=status[blocks[i].getAttribute('data-ship-winter')];
    if(!s)continue;
    blocks[i].setAttribute('data-season-state',s[0]);
    var line=blocks[i].querySelector('[data-ship-winter-status]');
    if(line)line.textContent=s[1];
  }
})();
