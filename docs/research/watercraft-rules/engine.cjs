'use strict';
// Offline research only. Inputs are explicit scenario assertions, not live observations.
const STATES = ['MT', 'ID', 'WY'];
const SOURCE = {
  MT: 'https://fwp.mt.gov/conservation/aquatic-invasive-species/rules',
  MT_STATIONS: 'https://fwp.mt.gov/conservation/aquatic-invasive-species/watercraft-inspection-stations',
  ID: 'https://agri.idaho.gov/pressrelease/watercraft-inspection-stations-open-for-2026-season-in-idaho/',
  ID_LOCAL: 'https://invasivespecies.idaho.gov/snake-river-access',
  WY: 'https://wgfd.wyo.gov/Regulations/Boating/Aquatic-Invasive-Species',
  WY_REGISTER: 'https://rules.wyo.gov/AjaxHandler.ashx?handler=GetRuleVersionHTML&RULE_VERSION_ID=25559',
  WY_MIRROR: 'https://app.midpage.ai/laws/wy-rules/a040/p0001/c62-8c47eb'
};
const VERSION = '2026-11-30';
function day(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new TypeError('ISO calendar date required');
  const n = Date.parse(s + 'T00:00:00Z');
  if (!Number.isFinite(n) || new Date(n).toISOString().slice(0,10) !== s) throw new TypeError('Invalid calendar date');
  return n / 86400000;
}
function enumValue(v, allowed, key) {
  if (!allowed.includes(v)) throw new TypeError('Invalid ' + key);
}
function tri(v,key) { enumValue(v,[true,false,null],key); }
function receiptStatus(r, date, lastContact) {
  if (!r) return 'missing';
  if (r.sameCraft !== true || r.authorized !== true || r.prohibited !== false || r.receipt !== true) return 'invalid';
  if (![true,false].includes(r.sealRequired)) return 'unknown';
  if (r.sealRequired && r.sealIntact !== true) return 'invalid';
  const inspected = day(r.inspectedOn);
  if (inspected > day(date)) return 'invalid';
  if (r.validThrough != null && day(r.validThrough) < day(date)) return 'expired';
  // No universal 30-day ordinary seal expiration is invented.
  if (lastContact == null) return 'unknown';
  if (lastContact !== 'never' && day(lastContact)>day(date)) return 'invalid';
  if (lastContact !== 'never' && (day(lastContact) > inspected ||
      (day(lastContact) === inspected && r.afterLastContact !== true))) return 'invalid';
  return 'usable';
}
function assess(input) {
  const {state,date,craft,station,ruleEvidence,lastContact,receipt,nonresident,entering,exposure,flatheadOutside,divideWest,ballast,localZone} = input;
  enumValue(state, STATES,'state'); day(date);
  // This is a November 30 snapshot; no future or historical authority coverage is asserted.
  enumValue(ruleEvidence,['reviewed-fixture','indexed-only','unavailable','conflict','stale'],'ruleEvidence');
  enumValue(station,['open-encountered','none-confirmed','closed-only','unknown'],'station');
  enumValue(craft.kind,['rigid','inflatable','paddleboard','other'],'craft.kind');
  tri(craft.motorized,'motorized'); tri(nonresident,'nonresident'); tri(entering,'entering');
  tri(flatheadOutside,'flatheadOutside'); tri(divideWest,'divideWest'); tri(ballast,'ballast');
  enumValue(exposure,['none-confirmed','within-30-days','unknown'],'exposure');
  enumValue(localZone,['ordinary','mid-snake-common','mid-snake-conflict','unknown'],'localZone');
  if (craft.kind==='inflatable' && (!Number.isFinite(craft.lengthFt)||craft.lengthFt<=0)) throw new TypeError('Inflatable length required');
  if (lastContact != null && lastContact !== 'never' && day(lastContact)>day(date)) throw new TypeError('Future water contact');
  const rows=[];
  const add=(id,status,reason,source=SOURCE[state])=>rows.push({id,status,reason,source});
  const rec=receiptStatus(receipt,date,lastContact);
  const open=station==='open-encountered', noStop=station==='none-confirmed';
  const inScope=date===VERSION;
  // Candidate logic can be replayed at seasonal boundaries; only a reviewed snapshot
  // can support research conclusions on its own date. WY remains provisional in every case.
  if (!inScope) add('rule-date','unknown','Date outside the observed snapshot; boundary replay only');
  if (ruleEvidence!=='reviewed-fixture') add('authority','unknown','Rule evidence '+ruleEvidence);
  if (state==='WY') add('filed-authority','unknown','Filed HTML retrieved; repeated runner delivery, review and route/station evidence remain unverified',SOURCE.WY_REGISTER);
  add('roadside',open?'required':noStop?'not-triggered':'unknown',
    open?'Stop at the encountered mandatory station; do not use this model to bypass posted directions':
    noStop?'Scenario asserts no encountered mandatory station':'Closed or missing station evidence is not a route exemption',
    state==='MT'?SOURCE.MT_STATIONS:SOURCE[state]);
  if(state==='MT') {
    const cross=entering===true||divideWest===true||flatheadOutside===true;
    const recognized=receipt && ['MT','ID','WY'].includes(receipt.state) && rec==='usable' && noStop;
    add('prelaunch',cross?(recognized&&flatheadOutside===false&&divideWest===false?'conditional-receipt':'required'):
      [entering,divideWest,flatheadOutside].includes(null)?'unknown':'not-triggered',
      recognized?'Receipt may meet ordinary entry requirement; special watershed triggers remain independent':'Evaluate state entry and separate watershed triggers');
    add('flathead',flatheadOutside===true?'required':flatheadOutside===false?'not-triggered':'unknown','Separate Flathead Basin inspection condition');
    add('ballast',ballast===true&& (entering===true||divideWest===true)?'required':ballast===false?'not-triggered':'unknown','Ballast/bladder decontamination scope');
    add('pass',nonresident===true?'required':nonresident===false?'not-triggered':'unknown','Nonresident vessel AIS prevention pass; no fees asserted');
  }
  if(state==='ID') {
    const recent=exposure==='within-30-days', local=localZone==='mid-snake-common';
    const idTrigger=entering===true||recent||local?'required':entering===false&&exposure==='none-confirmed'&&localZone==='ordinary'?'not-triggered':'unknown';
    add('prelaunch',idTrigger,'Out-of-state entry, recent infested-water exposure and local containment independently trigger inspection; no reciprocal exemption established');
    add('decontamination',idTrigger,'Confirm applicable inspection/decontamination process with Idaho inspector');
    add('drain-plugs','required','Drain water and remove or open barriers preventing drainage during land transport','https://invasivespecies.idaho.gov/watercraft-inspection-stations/');
    const stickerExempt=craft.kind==='inflatable'&&craft.lengthFt<10&&craft.motorized===false;
    const exemptionUncertain=craft.kind==='inflatable'&&craft.lengthFt<10&&craft.motorized===null || craft.kind==='paddleboard'||craft.kind==='other';
    add('sticker',stickerExempt?'not-triggered':exemptionUncertain?'unknown':nonresident===true?'required':'unknown',
      'Idaho sticker exemption requires inflatable, nonmotorized and strictly less than ten feet; resident registration and unsupported classifications are not modeled',
      'https://invasivespecies.idaho.gov/invasive-species-sticker-faqs');
    add('local-decontamination',localZone==='mid-snake-common'?'required':localZone==='ordinary'?'not-triggered':'unknown',
      localZone==='mid-snake-conflict'?'Published reach descriptions differ; authority confirmation required':'Specific reach requires entry inspection and exit decontamination',SOURCE.ID_LOCAL);
  }
  if(state==='WY') {
    const revised=date>='2026-11-01';
    const exempt=craft.kind==='paddleboard'&&craft.motorized===false || craft.kind==='inflatable'&&craft.motorized===false&&craft.lengthFt<=10;
    const uncertainExemption=craft.kind==='other'||craft.kind==='paddleboard'&&craft.motorized!==false||craft.kind==='inflatable'&&craft.lengthFt<=10&&craft.motorized===null;
    const seasonal=date.slice(5)>='03-01'&&date.slice(5)<='11-30';
    let candidate='unknown';
    if(revised&&exempt) candidate='not-triggered';
    else if(open||exposure==='within-30-days') candidate='required';
    else if(exposure==='none-confirmed'&&noStop&&entering===true) {
      if(!seasonal) candidate='not-triggered';
      else if(rec==='usable'&&receipt.state==='WY') candidate='conditional-receipt';
      else if(rec==='usable'&&receipt.state!=='WY') candidate='unknown';
      else candidate='required';
    }
    // Old-version inspection/decal rules are deliberately not modeled.
    if(!revised||uncertainExemption) candidate='unknown';
    add('prelaunch-candidate','unknown','Filed-text candidate replay: '+candidate,SOURCE.WY_REGISTER);
    add('decal-candidate','unknown','Unverified revised-rule replay: '+(!revised||uncertainExemption||craft.motorized===null?'unknown':exempt?'not-triggered':craft.motorized?'unknown':'required'),SOURCE.WY_REGISTER);
    if(receipt&&receipt.prohibited===true) add('prohibited-seal','required','Contact an authorized inspector; no launch clearance',SOURCE.WY);
    if(exempt&&open) add('roadside-exemption-conflict','unknown','Revised chapter exemption and broad agency stop guidance need reconciliation; obey posted directions',SOURCE.WY);
  }
  if(rec==='expired'||rec==='invalid'||rec==='unknown') add('receipt-review','unknown','Inspection proof '+rec);
  if(station==='closed-only'||station==='unknown') add('station-alternative','unknown','Contact the official agency for current hours or an authorized inspector; no launch clearance');
  // No snapshot or provisional Wyoming rule can convey a positive legal determination.
  const authorityUsable=inScope&&ruleEvidence==='reviewed-fixture'&&state!=='WY';
  const evaluated=rows.map(row=>authorityUsable||row.status==='unknown'?row:
    {...row,candidateStatus:row.status,status:'unknown',reason:'Unverified authority or date; candidate only. '+row.reason});
  return {mode:'research-only',state,date,receiptStatus:rec,authorityUsable,rows:evaluated,visitorClearance:false,productionEligible:false};
}
module.exports={assess,receiptStatus,day,SOURCE,VERSION};
