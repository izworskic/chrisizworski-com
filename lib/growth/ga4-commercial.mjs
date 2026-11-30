// Bounded, server-side aggregate reports using the existing GA4 client.
import scorecard from "./commercial-scorecard.js";

const paths = new Set([...scorecard.shippingPaths, ...scorecard.seasonalPaths]);
export const HANDOFF_SCOPE = "shipping-owned-destination-ids-v1";
// Only fixed, owned destinations from the shipping network; not external sources or same-page jumps.
const destinations = Object.freeze([
  "ship-tracker", "great-lakes-freighter-tracking", "soo-locks", "duluth-canal-park",
  "welland-canal", "freighter-winter-layup", "great-lakes-freighter-winter-layup",
  "great-lakes-gazette", "great-lakes-gazette-edition", "detroit-freighters",
  "st-lawrence-seaway", "thousand-islands-ships", "st-clair-river-ships",
  "eisenhower-lock", "calumet-river-watch", "cuyahoga-river-watch", "great-lakes-buoys",
  "winter-freighter-guide"
]);
const inList = (fieldName, values) => ({filter:{fieldName,inListFilter:{values,caseSensitive:true}}});
const exact = (fieldName,value) => ({filter:{fieldName,stringFilter:{matchType:"EXACT",value,caseSensitive:true}}});

function parse(data, metric) {
  if (!data || data.metadata?.subjectToThresholding || data.metadata?.dataLossFromOtherRow ||
      data.metadata?.samplingMetadatas?.length || data.metadata?.dataTruncationReasons?.length ||
      data.metadata?.schemaRestrictionResponse?.activeMetricRestrictions?.length)
    throw Error("report-incomplete");
  if (data.dimensionHeaders?.length !== 1 || data.dimensionHeaders[0]?.name !== "pagePath" ||
      data.metricHeaders?.length !== 1 || data.metricHeaders[0]?.name !== metric)
    throw Error("report-schema-mismatch");
  const rows = data.rows || [];
  if (!Array.isArray(rows) || !Number.isSafeInteger(data.rowCount ?? 0) || (data.rowCount ?? 0) !== rows.length || rows.length > paths.size)
    throw Error("report-incomplete");
  const values = new Map();
  for (const row of rows) {
    const path = row.dimensionValues?.[0]?.value;
    const raw = row.metricValues?.[0]?.value;
    if (!paths.has(path) || values.has(path) || typeof raw !== "string" || !/^\d+$/.test(raw) ||
        !Number.isSafeInteger(Number(raw))) throw Error("report-row-invalid");
    values.set(path, Number(raw));
  }
  return values;
}

export async function collectCommercialMetrics({runReport,window}) {
  const common = [inList("hostName",["chrisizworski.com","www.chrisizworski.com"]),inList("pagePath",[...paths])];
  const requests = [
    ["active","activeUsers",[]],
    ["returning","activeUsers",[exact("newVsReturning","returning")]],
    ["handoffs","eventCount",[exact("eventName","tool_open"),inList("customEvent:tool_id",[...destinations])]]
  ];
  const results = await Promise.all(requests.map(async ([key,metric,extra]) => {
    try {
      const response = await runReport({
        dateRanges:[{startDate:window.startDate,endDate:window.endDate}],
        dimensions:[{name:"pagePath"}],metrics:[{name:metric}],
        dimensionFilter:{andGroup:{expressions:[...common,...extra]}},limit:String(paths.size),keepEmptyRows:false
      });
      return [key,{state:"ok",values:parse(response,metric)}];
    } catch(error) {
      const msg = String(error?.message || "");
      const code = /^(ga4-\d{3}|report-incomplete|report-schema-mismatch|report-row-invalid)$/.test(msg) ? msg : "report-unavailable";
      return [key,{state:"unavailable",code,values:new Map()}];
    }
  }));
  const by = Object.fromEntries(results);
  const records = [...paths].map(path=>{
    const active = by.active.values.get(path) ?? null;
    const returning = by.returning.values.get(path) ?? null;
    return {page:"https://chrisizworski.com"+path,activeUsers:active,
      returningUsers:active !== null && returning !== null && returning <= active ? returning : null,
      ownedToolHandoffs:by.handoffs.values.get(path) ?? null};
  });
  return {scope:HANDOFF_SCOPE,reportWindow:{...window},records,
    status:Object.fromEntries(results.map(([key,{state,code}])=>[key,{state,...(code?{code}:{})}]))};
}
