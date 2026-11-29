'use strict';

const { buildDecision } = require('./engine');
const { enrichHouse, fetchCurrentMortgageRate } = require('./data-sources');

function bodyOf(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body); } catch { return null; }
  }
  return null;
}

function parseHouseInput(body) {
  if(!body||typeof body!=='object'||Array.isArray(body))return null;
  const number=v=>(typeof v==='number'||typeof v==='string'&&/^\d+(?:\.\d+)?$/.test(v.trim()))&&Number.isFinite(Number(v))?Number(v):NaN;
  const address=typeof body.address==='string'?body.address.trim():'';
  const askingPrice=number(body.askingPrice),downPayment=number(body.downPayment);
  const hasRateOverride=body.ratePct!==''&&body.ratePct!=null,ratePct=hasRateOverride?number(body.ratePct):null;
  if(address.length<6||address.length>300||!Number.isFinite(askingPrice)||askingPrice<=0||askingPrice>1000000000||!Number.isFinite(downPayment)||downPayment<0||downPayment>askingPrice||(hasRateOverride&&(!Number.isFinite(ratePct)||ratePct<0||ratePct>25)))return null;
  return {address,askingPrice,downPayment,hasRateOverride,ratePct};
}
module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Vary', 'Accept-Encoding');

  if (req.method === 'GET') {
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=21600, stale-while-revalidate=86400');
    const mortgageRate = await fetchCurrentMortgageRate();
    return res.status(200).json({
      mortgageRate,
      defaults: {
        termYears: 30,
        maintenanceRatePct: 1,
        pmiRatePct: 0.6,
          closingCostPlanningRangePct: [2, 5],
      },
      intake: {
        required: ['address', 'askingPrice', 'downPayment'],
        prefilledEditable: ['ratePct'],
        note: 'The opening form prefills the latest available daily 30-year conforming mortgage average. Users can replace it with their own lender rate before calculating.',
      },
    });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  }

  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  const body = bodyOf(req);
  if (!body) return res.status(400).json({ error: 'INVALID_JSON' });

  const parsed = parseHouseInput(body);
  if (!parsed) return res.status(400).json({
    error: 'INVALID_INPUT',
    message: 'Enter a U.S. street address, a finite positive asking price, a down payment between zero and the price, and an optional rate from 0% to 25%.',
  });
  const {address,askingPrice,downPayment,hasRateOverride,ratePct}=parsed;

  const enrichment = await enrichHouse(address);
  const result = buildDecision({ address, askingPrice, downPayment, ratePct: hasRateOverride ? ratePct : '' }, enrichment);

  return res.status(200).json({
    generatedAt: new Date().toISOString(),
    ...result,
    privacy: {
      analytics: 'Interaction names only; exact address and financial values are not sent as analytics event parameters.',
    },
  });
};

module.exports.parseHouseInput=parseHouseInput;
