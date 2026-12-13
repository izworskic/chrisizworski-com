'use strict';

// All times are elapsed round-trip hours. Round the fuel bill once, then use cents.
function compareTrip(v) {
  const cents = x => Math.round(x * 100);
  const fuel = Math.round(2 * cents(v.miles) * cents(v.gas) / cents(v.mpg));
  const road = fuel + cents(v.tolls) + cents(v.rooms) + cents(v.wear);
  const flight = (fare, fees, ground, hours) => {
    const extras = cents(fees) + cents(ground);
    const cost = cents(fare) * v.people + extras;
    const limit = Math.floor((road - extras) / v.people);
    return { cost, hours, limit, extras };
  };
  return {fuel, road, first:flight(v.fare,v.fees,v.ground,v.airTime),
    second:v.another ? flight(v.fareB,v.feesB,v.groundB,v.timeB) : null};
}
if (typeof module !== 'undefined') module.exports = compareTrip;
if (typeof document !== 'undefined') {
  const form = document.querySelector('form');
  const byId = id => document.getElementById(id);
  const set = (id, value) => { byId(id).textContent = value; };
  const usd = n => (n/100).toLocaleString('en-US', {
    style:'currency', currency:'USD', minimumFractionDigits:n%100 ? 2 : 0
  });
  const hours = x => Number(x.toFixed(2)) + ' h';
  function trade(a, b) {
    const diff = Math.round((a.hours - b.hours)*100)/100;
    if (!diff) return 'Both take the same time.';
    const fast = diff < 0 ? a : b;
    const premium = fast.cost - (fast === a ? b : a).cost;
    return fast.name + ' saves ' + hours(Math.abs(diff)) +
      (premium > 0 ? ' for an extra ' + usd(premium) + ' (about ' +
       usd(Math.round(premium/Math.abs(diff))) + ' per hour for the group).' :
       ' at no extra cost.');
  }
  function draw(edited) {
    const other = form.elements.another.checked;
    byId('alternate').hidden = byId('alternate').disabled = !other;
    byId('optionB').hidden = byId('between').hidden = !other;
    set('mode', edited ? 'Your estimate · check every input' : 'Example trip · edit below');
    const fields = Array.from(form.querySelectorAll('input[type=number]:enabled'));
    const invalid = fields.find(el => !el.validity.valid);
    byId('result').hidden = !!invalid;
    byId('error').hidden = !invalid;
    if (invalid) {
      set('error','Check ' + (invalid.closest("fieldset")?.querySelector("legend").textContent || "Trip") + " " + invalid.labels[0].textContent.trim() + '. ' + invalid.validationMessage);
      byId('error').href = '#' + invalid.id;
      return;
    }
    const v = Object.fromEntries(fields.map(el => [el.name, el.valueAsNumber]));
    const {road, first, second, fuel} = compareTrip({...v,another:other});
    const drive = {name:'Driving',cost:road,hours:v.roadTime};
    first.name = other ? 'Flight A' : 'Flying';
    if (second) second.name = 'Flight B';
    const options = [drive,first,second].filter(Boolean);
    const sorted = [...options].sort((a,b) => a.cost-b.cost || a.hours-b.hours);
    const gap = sorted[1].cost - sorted[0].cost;
    set('verdict',gap ? sorted[0].name+' saves '+usd(gap) :
        sorted.filter(x => x.cost === sorted[0].cost).map(x=>x.name).join(' & ')+' tie');
    set('context',other ? 'Compared with the next cheapest option' : 'Round trip for '+v.people+(v.people===1?' traveler':' travelers'));
    const max = Math.max(1,...options.map(x=>x.cost));
    options.forEach((o,i) => {
      set('name'+i,o.name);
      set('total'+i,usd(o.cost));
      set('time'+i,hours(o.hours));
      byId('bar'+i).style.width = 100*o.cost/max+'%';
      if (i) {
        set('target'+i, o.limit < 0 ? 'Even a free ticket costs more with these extras.' :
          'Fare to match or beat driving: '+usd(o.limit)+' per person.');
        set('trade'+i,trade(drive,o));
      }
    });
    if (other) set('between',trade(first,second));
    set('fuel',usd(fuel)+' in gas + '+usd(road-fuel)+' in other driving costs');
  }
  form.addEventListener('input',()=>draw(true));
  form.addEventListener('submit',e=>{e.preventDefault();byId('board').focus();});
  form.addEventListener('reset',()=>setTimeout(()=>draw(false),0));
  byId('print').onclick = () => window.print();
  draw(false);
  form.hidden = byId('board').hidden = false;
}
