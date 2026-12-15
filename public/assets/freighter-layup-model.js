/* Winter Layup: evidence and vessel identity policy (browser + Node.js).
 * No AIS-based winter classification. No name-similarity auto-merges.
 * Identity keys persist between winter seasons; berth events do NOT.
 */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.FreighterLayupModel=api;
})(typeof window!=='undefined'?window:this,function(){
  'use strict';
  const STATUSES=Object.freeze({
    confirmed_historical:{label:'Verified historical layup',weight:2},
    reported_historical:{label:'Reported historical layup',weight:1},
    confirmed_current:{label:'Confirmed this winter',weight:3},
    reported_current:{label:'Reported this winter',weight:2},
    departed_current:{label:'Departed after winter layup',weight:1}
  });
  const CLASSES=Object.freeze(['port_authority','maritime_historical_society','local_maritime_museum','operator_statement','journalistic_report','community_report','operator','official_agency']);
  function normalizeName(value){
    return String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('en-US')
      .replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,' ');
  }
  function validImo(value){
    if(value===null||value===undefined||value==='')return true;
    const str=String(value).replace(/^IMO\s*/i,'');
    if(!/^\d{7}$/.test(str))return false;
    const sum=[7,6,5,4,3,2].reduce((acc,n,i)=>acc+Number(str[i])*n,0);
    return sum%10===Number(str[6]);
  }
  function validMmsi(value){return value==null||value===''||/^\d{9}$/.test(String(value))}
  function identityKey(v){return String(v.identity?.key||v.id||'').trim()}
  function validateRegistry(data){
    const errors=[];
    if(!data||!Array.isArray(data.seasons)||!Array.isArray(data.harbors))return ['missing seasons or harbors'];
    const harborIds=new Set();
    for(const h of data.harbors){
      if(!h.id||harborIds.has(h.id))errors.push('duplicate harbor '+String(h.id));
      harborIds.add(h.id);
      if(h.coordinatePrecision!=='approximate_harbor_reference_not_dock')errors.push('unsupported coordinate precision '+h.id);
      if(!Number.isFinite(h.lat)||!Number.isFinite(h.lon))errors.push('invalid harbor reference '+h.id);
    }
    const seenSeasons=new Set(),stableIds=new Map(),identityAliases=new Map();
    for(const season of data.seasons){
      if(!season.id||seenSeasons.has(season.id))errors.push('duplicate season '+String(season.id));
      seenSeasons.add(season.id);
      if(!Array.isArray(season.records)){errors.push('no season records '+season.id);continue}
      const within=new Set();
      if(season.state==='upcoming_unconfirmed'&&season.records.length)errors.push('unconfirmed future season cannot contain dated layups');
      for(const v of season.records){
        const key=identityKey(v);
        if(!key||!v.id||within.has(key))errors.push('duplicate or missing vessel id '+key+' in '+season.id);
        within.add(key);
        if(v.identity&&v.identity.key!==v.id)errors.push('identity mismatch '+v.id);
        if(!validImo(v.identity?.imo))errors.push('invalid IMO '+v.id);
        if(!validMmsi(v.identity?.mmsi))errors.push('invalid MMSI '+v.id);
        if(!harborIds.has(v.harborId))errors.push('unknown harbor '+v.id);
        if(!STATUSES[v.status])errors.push('unsupported evidence status '+v.id);
        if(!CLASSES.includes(v.evidenceClass))errors.push('unclassified source '+v.id);
        if(!/^\d{4}-\d\d-\d\d$/.test(v.statusAsOf||'')||Number.isNaN(Date.parse(v.statusAsOf)))errors.push('missing as-of '+v.id);
        if(!v.evidence||!/^https:\/\//.test(v.evidence.url||'')||!v.evidence.publisher)errors.push('missing source '+v.id);
        if(v.status==='confirmed_historical'&&v.evidenceClass==='community_report')errors.push('community report cannot confirm layup '+v.id);
        if(v.berthPrecision==='dock_documented'&&!/(dock|pier|elevator|shipyards|graving)/i.test(v.berth||''))errors.push('vague claimed dock '+v.id);
        if(!['dock_documented','facility_reported','berth_unverified'].includes(v.berthPrecision))errors.push('missing berth precision '+v.id);
        if(!Array.isArray(v.events)||!v.events.length)errors.push('missing dated history '+v.id);
        const past=stableIds.get(key);
        if(past&&normalizeName(past)!==normalizeName(v.name))errors.push('identity label changed across seasons '+key);
        stableIds.set(key,v.name);
        for(const alias of [v.name,...(v.aliases||[])]){
          const norm=normalizeName(alias);
          if(!norm)errors.push('blank vessel alias '+key);
          const owner=identityAliases.get(norm);
          if(owner&&owner!==key)errors.push('ambiguous alias '+alias+' for '+owner+' and '+key);
          identityAliases.set(norm,key);
        }
      }
    }
    return errors;
  }
  function findVessel(records,query){
    const q=normalizeName(query);
    if(!q)return {match:null,reason:'blank'};
    const matches=(records||[]).filter(v=>[v.name,...(v.aliases||[])].some(alias=>normalizeName(alias)===q));
    return matches.length===1?{match:matches[0],reason:'exact_curated_identity'}:
      {match:null,reason:matches.length?'ambiguous':'no_exact_match'};
  }
  function matchesSearch(v,query){
    const q=normalizeName(query);
    if(!q)return true;
    const terms=[v.name,...(v.aliases||[]),v.berth||'',v.harborId||''];
    return terms.some(term=>normalizeName(term).includes(q));
  }
  function classify(v,season){
    if(!season||!v||!STATUSES[v.status])return {label:'Unknown',isCurrent:false,confirmed:false};
    const historic=season.state==='historical_snapshot';
    return {label:STATUSES[v.status].label,isCurrent:season.state==='active_current',confirmed:(historic&&v.status==='confirmed_historical')||(season.state==='active_current'&&v.status==='confirmed_current'),reported:(historic&&v.status==='reported_historical')||(season.state==='active_current'&&v.status==='reported_current'),departed:v.status==='departed_current',asOf:v.statusAsOf};
  }
  function totals(season){
    const records=season?.records||[];
    return {documented:records.length,confirmed:records.filter(v=>classify(v,season).confirmed).length,
      reported:records.filter(v=>classify(v,season).reported).length,
      harbors:new Set(records.map(v=>v.harborId)).size};
  }
  // Evidence-only harbor decision. History cannot substitute for an unreported live season.
  // Each option represents actual source-dated records in one explicit winter.
  function harborEvidenceOptions(archive, harborId, currentSeasonId, selectedSeasonId) {
    if(!archive?.harbors?.some(h=>h.id===harborId)||!Array.isArray(archive?.seasons))return null;
    const summarize = (season,kind) => {
      const sourceRecords=(season?.records||[]).filter(v=>v.harborId===harborId&&
        (kind==='current'?['confirmed_current','reported_current'].includes(v.status):
          ['confirmed_historical','reported_historical'].includes(v.status)));
      const dates=sourceRecords.map(v=>v.statusAsOf).filter(v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')).sort();
      return {id:season?.id||currentSeasonId,label:season?.label||'Winter '+currentSeasonId,
        count:sourceRecords.length,confirmed:sourceRecords.filter(v=>v.status==='confirmed_'+kind).length,
        reported:sourceRecords.filter(v=>v.status==='reported_'+kind).length,
        latestAsOf:dates.at(-1)||null};
    };
    const live=archive.seasons.find(s=>s.id===currentSeasonId&&s.state==='active_current');
    const current=summarize(live||{id:currentSeasonId,label:'Winter '+currentSeasonId,records:[]},'current');
    const history=archive.seasons.filter(s=>s.state==='historical_snapshot')
      .sort((a,b)=>b.id.localeCompare(a.id))
      .map(s=>summarize(s,'historical')).filter(s=>s.count>0);
    return {harborId,current,history,selectedSeasonId,
      selected:current.id===selectedSeasonId?current:history.find(s=>s.id===selectedSeasonId)||null};
  }
  // An independent report of movement can explain a layup, never establish it.
  // Match a reviewed ship, destination AND winter. October approaches must
  // explicitly name the winter they precede and be no later than the berth.
  function passageIndex(archive,notes){
    const ships=new Map(), ports=new Set(archive.harbors.map(h=>h.id));
    const register=v=>{
      if(!ships.has(v.id))ships.set(v.id,{id:v.id,name:v.name,aliases:[],records:{},notes:{}});
      const ship=ships.get(v.id);
      ship.aliases=[...new Set([...ship.aliases,...(v.aliases||[])])];
      return ship;
    };
    for(const s of archive.seasons)for(const v of s.records)register(v).records[s.id]=v;
    for(const n of Array.isArray(notes)?notes:[]){
      if(!n?.name||!n.id||!ports.has(n.harborId)||!archive.seasons.some(s=>s.id===n.season)||
        !['lock_passage','winter_arrival','port_entry','yard_move','layup_date','facility_note'].includes(n.kind)||
        !n.text||!n.publisher||!/^https:\/\//.test(n.source)||!/^\d{4}-\d{2}-\d{2}$/.test(n.date))continue;
      const year=Number(n.season.slice(0,4));
      const parsed=new Date(n.date+'T00:00:00Z');
      if(!Number.isFinite(+parsed)||parsed.toISOString().slice(0,10)!==n.date||
        n.date<year+'-10-01'||n.date>=(year+1)+'-11-01')continue;
      const existing=ships.get(n.id);
      if(existing&&normalizeName(existing.name)!==normalizeName(n.name))continue;
      const v=existing?.records[n.season];
      if(v&&(v.harborId!==n.harborId||n.date>(v.locationDate||v.evidence.published||v.statusAsOf)))continue;
      if(!v&&['layup_date','facility_note'].includes(n.kind))continue;
      const ship=register(n);
      (ship.notes[n.season]||=[]).push(n);
    }
    return [...ships.values()].sort((a,b)=>a.name.localeCompare(b.name));
  }
  function passageLookup(ships,input,exactOnly=false){
    const q=normalizeName(input);
    if(!q)return [];
    const names=v=>[v.name,...v.aliases].map(normalizeName);
    const exact=ships.filter(v=>names(v).includes(q));
    if(exact.length||exactOnly)return exact;
    return ships.filter(v=>names(v).some(alias=>alias.includes(q)));
  }
  function passageStory(ship,season,offline=false){
    const v=ship.records[season.id], notes=ship.notes[season.id]||[];
    const historic=season.state==='historical_snapshot', report=classify(v,season);
    const steps=[], events=v?.events||[];
    const labels={lock_passage:'Final Soo passage',port_entry:'Port entry',yard_move:'Shipyard transfer',
      winter_arrival:'Winter arrival',layup_date:'Reported layup date',facility_note:'Reported facility'};
    for(const n of notes){
      steps.push({...n,label:labels[n.kind]});
      if(n.context?.source?.startsWith('https://'))steps.push({...n.context,date:n.date,label:'Winter listing'});
    }
    const locationDate=v?.locationDate||v?.evidence.published||v?.statusAsOf;
    const transfers=notes.some(n=>n.kind==='yard_move');
    const state=!v?(offline?'unavailable':transfers?'transfer':notes.length?'movement':'unknown')
      :report.departed?'departed':report.confirmed?'confirmed':'reported';
    const known=!!v&&!report.departed&&v.berthPrecision==='dock_documented'&&report.confirmed;
    const label=!v?({transfer:'Yard move only',movement:'Passage only',unavailable:'Winter reports unavailable',unknown:'No winter report yet'})[state]
      :report.departed?'Left winter berth':known?'Location confirmed':report.confirmed?'Layup confirmed':v.berthPrecision==='facility_reported'?'Facility reported':'Layup reported';
    if(v){
      const eventLabels={arrival:'Winter arrival',reported_arrival:'Listed arrival',reported_layup_arrival:'Reported arrival',
        reported_berth_move:'Reported move',departure:'Departure',reported_departure:'Reported departure',maintenance:'Shipyard work',status_update:'Update',berth_change:'Berth change'};
      for(const e of events){
        // A roster or a single-source winter listing is one assertion, not
        // independent proof of both a final passage and an occupied dock.
        if(!eventLabels[e.type]||!e.source?.startsWith('https://')||
           (e.source===v.evidence.url&&['arrival','berth_change','reported_arrival'].includes(e.type)))continue;
        steps.push({...e,label:eventLabels[e.type],publisher:e.source===v.evidence.url?v.evidence.publisher:null});
      }
      const arrival=events.find(e=>['arrival','reported_arrival'].includes(e.type)&&e.source===v.evidence.url);
      const when=v.locationDate||arrival?.date||locationDate;
      const detail=v.berthPrecision==='berth_unverified'?'The specific berth is unverified.':v.berth.split(' — ')[0]+'.';
      if(!steps.some(step=>step.source===v.evidence.url&&step.type==='reported_layup_arrival'))
        steps.push({date:when,label:report.departed?'Earlier layup':known?'Confirmed location':report.confirmed?'Confirmed layup':'Winter listing',
        text:arrival&&report.confirmed?arrival.text:detail+(v.berthPrecision==='facility_reported'?' Exact berth unverified.':''),
        source:v.evidence.url,publisher:v.evidence.publisher});
    }
    steps.sort((a,b)=>a.date.localeCompare(b.date)||Number(a.kind==='facility_note')-Number(b.kind==='facility_note'));
    return {state,label,steps,record:v,historic,harborId:v?.harborId||notes[0]?.harborId,
      known,linked:!!v&&(notes.some(n=>['lock_passage','winter_arrival','port_entry'].includes(n.kind)&&n.source!==v.evidence.url)||
        events.some(e=>e.type==='arrival'&&e.source!==v.evidence.url&&e.date<=locationDate))};
  }
  return Object.freeze({passageIndex,passageLookup,passageStory,STATUSES,normalizeName,validImo,validMmsi,identityKey,validateRegistry,findVessel,matchesSearch,classify,totals,harborEvidenceOptions});
});
