/* Ship watch winter handoff: date-driven status line, no network calls. */
(function(){
  'use strict';
  var parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Detroit',month:'numeric',day:'numeric'}).formatToParts(new Date());
  var m=Number(parts.find(function(p){return p.type==='month'}).value),d=Number(parts.find(function(p){return p.type==='day'}).value);
  var md=m*100+d;
  var status={
    soo:md>=1216&&md<=1231||md>=101&&md<=115?['final','Final weeks of the season: the Soo Locks are scheduled to close January 15 unless the Corps extends the season.']
      :md>=116&&md<=131?['winter','The Soo Locks\u2019 scheduled season ended January 15 (the Corps sometimes extends it a few days). Freighters are heading into winter layup until the locks reopen March 25.']
      :md>=201&&md<=324?['winter','Winter layup now: most Great Lakes freighters are tied up until the Soo Locks reopen March 25.']
      :['open','Shipping season is open. It runs until the Soo Locks close in mid-January.'],
    seaway:md>=1201&&md<=1231?['final','Final weeks of the season: the Seaway usually closes in late December on dates the Seaway corporations publish each year.']
      :md>=101&&md<=110?['winter','The Seaway season is ending: the last ships clear the locks in early January, and it reopens in late March.']
      :md>=111&&md<=320?['winter','The Seaway is closed for winter. It reopens in late March on dates the Seaway corporations publish each year.']
      :md>=321&&md<=331?['open','The Seaway reopens in late March; check the Seaway notices for this year’s opening day.']
      :['open','Shipping season is open. The Seaway usually closes in late December.']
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
