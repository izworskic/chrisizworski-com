'use strict';
const { normalize } = require('./soo-ais');
const BBOX = [41, -93, 49, -76];
// 82.5 square degrees, within the existing provider's 100-square-degree cap.
// Include lower Fox River west of -88°; same three boxes and one upstream request.
const BOXES = [[46, -93, 49, -84], [41, -88.1, 46, -81], [41, -81, 45, -76]];

async function loadFreighterFeed(timeoutMs = 9000, options = {}) {
  const headers = {Accept:'application/geo+json,application/json','User-Agent':'GreatLakesShipTracker/1.0 (+https://chrisizworski.com/great-lakes-freighter-tracking/)'};
  if (process.env.OPEN_WATERS_API_TOKEN) headers.Authorization = 'Bearer ' + process.env.OPEN_WATERS_API_TOKEN;
  const upstream = await fetch('https://ais.openwaters.io/v1/vessels?' + BOXES.map(box => 'bbox=' + box.join(',')).join('&'), {headers,signal:AbortSignal.timeout(timeoutMs)});
  if (!upstream.ok) throw new Error('AIS provider unavailable');
  const raw=await upstream.json(), now=Date.now(), data=normalize(raw,now,BBOX);
  return options.milwaukeeVoyage===true?require('./milwaukee-voyage').attachMilwaukeeVoyage(raw,data,now):data;
}
module.exports = { loadFreighterFeed };
