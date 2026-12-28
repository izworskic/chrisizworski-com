const DNR_LAYER = "https://services3.arcgis.com/Jdnp1TjADvSDxMAX/arcgis/rest/services/PRDBASPublicView/FeatureServer/0";
const SUPPLEMENTAL = require("../data/boat-launch-supplemental.json");

/*
 * Statewide public-launch inventory. The DNR Boating Access Sites layer is the
 * source of truth for both Great Lakes and inland launches. We deliberately do
 * not gate on `greatlakesaccess`: doing so made the product useless for inland
 * lakes and also exposed classification gaps on Great Lakes connecting rivers.
 */
const WHERE = [
  "launch_status='Open'",
  "latitude IS NOT NULL",
  "longitude IS NOT NULL",
].join(" AND ");

const CONNECTING_WATERS = ["Detroit River", "Saint Clair River", "Saint Marys River"];
const FIELDS = [
  "OBJECTID","globalid","facilityid","legacyid","name","labelname","waterbody","waterbodytype","bas_type","descrip","condition",
  "recpassport","rampcode_new","ownedby","administeringentity","dnradmin","maintby","collecttype","datasource","latitude","longitude",
  "nlanes","carrydown","npiers","ntrailerableparking","nvehicleonlyparking","nvaulttoilets","nflushtoilets",
  "nothertoilets","county","qaqc_1_date","qaqc_1_comments","referenceonly","gia","carrydowntype",
  "ncarrydownlaunches","flag","flagcomments","staffed","contact","phone","greatlakesaccess","parkingsurface",
  "waterwaysprogramconfirmation","operating_hours","launch_status","fish_cleaning_station",
  "local_watercraft_controls","accessible_feat_piers","accessible_feat_park","accessible_feat_ped_route",
  "accessible_feat_restroom","NameCounty","WaterbodyCounty","controls_county","closures_url","last_edited_date"
];

// DNR retired several columns (including bas_type) from this dedicated public
// point layer. Never send retired names to ArcGIS or query unrelated layers.
function publishedFields(metadata) {
  if (metadata?.serviceItemId !== "3eaf9804bf6f4bafb8e03aea660c9fce" ||
      metadata.id !== 0 || metadata.name !== "PRD Boating Access Sites" ||
      metadata.geometryType !== "esriGeometryPoint") {
    throw new Error("Unexpected Michigan DNR boating access layer");
  }
  const fields = new Set((metadata.fields || []).map(f => f.name));
  for (const key of ["OBJECTID", "name", "launch_status", "latitude", "longitude", "waterbody", "greatlakesaccess"]) {
    if (!fields.has(key)) throw new Error(`Michigan DNR layer is missing ${key}`);
  }
  return fields;
}

function sourceQuery(published, { all = false, fields = FIELDS } = {}) {
  const where = [];
  if (published.has("bas_type")) where.push("bas_type='Boating Access Site'");
  if (!all) where.push(WHERE);
  return {
    where: where.join(" AND ") || "1=1",
    outFields: fields.filter(name => published.has(name)).join(","),
    returnGeometry: "false",
    resultRecordCount: "2000",
    f: "json",
  };
}

function queryUrl(published) {
  return `${DNR_LAYER}/query?${new URLSearchParams(sourceQuery(published))}`;
}

function optionalYesNo(value) {
  const text = String(value ?? "").trim().toLowerCase();
  return text === "yes" ? true : text === "no" ? false : null;
}

function hasValue(value) {
  return value !== null && value !== undefined && String(value).trim() !== "";
}

function optionalNumber(value) {
  if (!hasValue(value)) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function sourceId(a) {
  const facility = hasValue(a.facilityid) ? String(a.facilityid).trim() : "";
  const global = hasValue(a.globalid) ? String(a.globalid).trim() : "";
  const object = hasValue(a.OBJECTID) ? String(a.OBJECTID).trim() : "";
  if (facility) return { id: `facility:${facility}`, sourceId: facility, idType: "facilityid" };
  if (global) return { id: `global:${global}`, sourceId: global, idType: "globalid" };
  if (object) return { id: `object:${object}`, sourceId: object, idType: "OBJECTID" };
  return null;
}

function reviewStatus(a = {}) {
  if (!Object.hasOwn(a, "flag")) return "dnr-listed";
  const flag = String(a.flag || "").trim();
  if (!flag) return "source-qualified";
  if (flag === "InProgress") return "dnr-review-in-progress";
  return "withhold";
}

function waterScope(a = {}) {
  const access = String(a.greatlakesaccess || "");
  const waterbody = String(a.waterbody || "").trim();
  if (access.startsWith("Yes") || CONNECTING_WATERS.includes(waterbody)) return "great-lakes";
  return "inland-or-other";
}

function eligibleAttributes(a = {}) {
  if (!hasValue(a.name)) return false;
  if (!sourceId(a)) return false;
  const lat = optionalNumber(a.latitude), lon = optionalNumber(a.longitude);
  if (lat === null || lon === null || lat < 41 || lat > 49 || lon < -91 || lon > -82) return false;
  if (Object.hasOwn(a, "bas_type") && a.bas_type !== "Boating Access Site") return false;
  if (optionalYesNo(a.referenceonly) === true) return false;
  if (reviewStatus(a) === "withhold") return false;
  return true;
}

/*
 * Michigan DNR publishes no plain county-name field. `county` is an integer
 * code, and NameCounty / WaterbodyCounty are display labels that append the
 * county as a "(Bay Co.)" suffix — which is why mapping county straight from
 * WaterbodyCounty printed "Saginaw River (Bay Co.)" as the county and made the
 * field useless for filtering or grouping.
 *
 * The suffix is present on all 1,152 open records and DNR cases it correctly,
 * including the awkward ones: Grand Traverse, Presque Isle, St. Clair,
 * St. Joseph, Van Buren. So it is parsed rather than rebuilt from the lowercase
 * controls_county slug, which concatenates those names ("grandtraverse",
 * "stclair") and would need a hand-maintained casing map to undo.
 */
const COUNTY_SUFFIX = /\(([^()]+?)\s+Co\.\)\s*$/;

function countyName(a = {}) {
  for (const label of [a.WaterbodyCounty, a.NameCounty]) {
    const match = COUNTY_SUFFIX.exec(String(label || "").trim());
    if (match) return match[1].trim();
  }
  const slug = String(a.controls_county || "").trim();
  return slug ? slug.charAt(0).toUpperCase() + slug.slice(1) : null;
}

/*
 * Hand-maintained supplemental records are typed by a person, so they arrive as
 * "Van Buren County" rather than the bare name the DNR path produces. Normalized
 * here so the field means one thing across every source.
 */
function bareCounty(value) {
  const text = String(value || "").trim();
  if (!text) return null;
  const suffix = COUNTY_SUFFIX.exec(text);
  if (suffix) return suffix[1].trim();
  return text.replace(/\s+Co(?:unty|\.)?$/i, "").trim() || null;
}

function normalizeFeature(feature, sourceUpdatedAt = null) {
  const a = feature?.attributes || {};
  if (a.launch_status !== "Open" || !eligibleAttributes(a)) return null;
  const identity = sourceId(a);
  const status = reviewStatus(a);
  return {
    id: identity.id,
    sourceType: "michigan-dnr",
    sourceId: identity.sourceId,
    sourceIdType: identity.idType,
    sourceUrl: DNR_LAYER,
    sourceLabel: "Michigan DNR Parks & Recreation boating access data",
    verificationStatus: status,
    detailsUnderReview: status === "dnr-listed" ? null : status === "dnr-review-in-progress",
    reviewNote: status === "dnr-review-in-progress" && hasValue(a.flagcomments) ? String(a.flagcomments).trim() : null,
    facilityId: hasValue(a.facilityid) ? String(a.facilityid).trim() : null,
    globalId: hasValue(a.globalid) ? String(a.globalid).trim() : null,
    objectId: a.OBJECTID ?? null,
    legacyId: a.legacyid ?? null,
    name: String(a.name).trim(),
    labelName: a.labelname || null,
    latitude: optionalNumber(a.latitude),
    longitude: optionalNumber(a.longitude),
    waterbody: a.waterbody || null,
    waterbodyType: a.waterbodytype || null,
    county: countyName(a),
    greatLakesAccess: a.greatlakesaccess || null,
    waterScope: waterScope(a),
    connectionBasis: waterScope(a) === "great-lakes" ? "dnr-great-lakes-or-connecting-water" : "dnr-statewide-boating-access",
    launchStatus: hasValue(a.launch_status) ? String(a.launch_status).trim() : null,
    facilityCondition: hasValue(a.condition) ? String(a.condition).trim() : null,
    rampClass: optionalNumber(a.rampcode_new),
    rampDescription: null,
    lanes: optionalNumber(a.nlanes),
    trailerParking: optionalNumber(a.ntrailerableparking),
    vehicleParking: optionalNumber(a.nvehicleonlyparking),
    carryDown: optionalYesNo(a.carrydown),
    carryDownType: a.carrydowntype || null,
    piers: optionalNumber(a.npiers),
    vaultToilets: optionalNumber(a.nvaulttoilets),
    flushToilets: optionalNumber(a.nflushtoilets),
    otherToilets: optionalNumber(a.nothertoilets),
    fee: a.recpassport || null,
    operatingHours: a.operating_hours || null,
    operator: a.dnradmin || a.maintby || a.administeringentity || a.ownedby || null,
    owner: a.ownedby || null,
    seasonalStatus: null,
    grantInAid: optionalYesNo(a.gia),
    waterwaysConfirmed: optionalYesNo(a.waterwaysprogramconfirmation),
    coordinateCollection: optionalNumber(a.collecttype),
    coordinatePrecision: null,
    coordinateSourceUrl: null,
    dataSource: a.datasource || null,
    qaDate: a.qaqc_1_date ?? null,
    lastEditedDate: a.last_edited_date ?? null,
    sourceUpdatedAt,
    closureUrl: a.closures_url || null,
    localWatercraftControls: a.local_watercraft_controls || null,
    description: a.descrip || null,
    address: null,
  };
}

function normalizeSupplemental(record = {}) {
  const latitude = optionalNumber(record.latitude);
  const longitude = optionalNumber(record.longitude);
  if (
    record.sourceType !== "municipal-supplemental" ||
    record.verificationStatus !== "municipal-source-qualified" ||
    !hasValue(record.id) || !hasValue(record.name) || !hasValue(record.operator) ||
    !hasValue(record.sourceUrl) || !hasValue(record.coordinateSourceUrl) ||
    latitude === null || longitude === null
  ) return null;
  return {
    ...record,
    county: bareCounty(record.county),
    id: String(record.id),
    sourceId: String(record.id),
    sourceIdType: "supplemental-registry",
    latitude,
    longitude,
    detailsUnderReview: false,
    waterScope: record.waterScope || "great-lakes",
    connectionBasis: "municipal-operator-source",
    launchStatus: record.launchStatus || "Open",
    facilityCondition: record.facilityCondition || null,
    rampClass: optionalNumber(record.rampClass),
    lanes: optionalNumber(record.lanes),
    trailerParking: optionalNumber(record.trailerParking),
    vehicleParking: optionalNumber(record.vehicleParking),
    piers: optionalNumber(record.piers),
    vaultToilets: optionalNumber(record.vaultToilets),
    flushToilets: optionalNumber(record.flushToilets),
    otherToilets: optionalNumber(record.otherToilets),
    grantInAid: false,
    waterwaysConfirmed: false,
    carryDown: false,
    coordinateCollection: null,
    qaDate: null,
    lastEditedDate: null,
    sourceUpdatedAt: record.verifiedAt || null,
  };
}

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: {
      accept: "application/json",
      "user-agent": "ChrisIzworskiBoatLaunchFinder/4.0 (+https://chrisizworski.com/michigan-boat-launches/)",
    },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Michigan DNR returned ${response.status}`);
  const data = await response.json();
  if (data?.error) throw new Error(data.error.message || "Michigan DNR query error");
  return data;
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  res.setHeader("Cache-Control", "public, s-maxage=1800, stale-while-revalidate=3600");

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const metadata = await fetchJson(`${DNR_LAYER}?f=json`);
    const published = publishedFields(metadata);
    const query = await fetchJson(queryUrl(published));
    const sourceUpdatedAt = metadata?.editingInfo?.lastEditDate || metadata?.lastEditDate || null;
    if (query?.exceededTransferLimit === true) {
      throw new Error("Michigan DNR truncated the result set; the inventory would be incomplete");
    }
    const dnrLaunches = (query.features || []).map(f => normalizeFeature(f, sourceUpdatedAt)).filter(Boolean);
    const supplementalLaunches = SUPPLEMENTAL.map(normalizeSupplemental).filter(Boolean);
    const unique = [...new Map([...dnrLaunches, ...supplementalLaunches].map(x => [x.id, x])).values()];
    if (!dnrLaunches.length) throw new Error("Michigan DNR returned no qualifying open boating access sites");
    const facilityConditionCounts = dnrLaunches.reduce((counts, launch) => {
      const key = launch.facilityCondition || "Not reported";
      counts[key] = (counts[key] || 0) + 1;
      return counts;
    }, {});

    return res.status(200).json({
      source: "Michigan DNR statewide boating access data plus source-qualified municipal supplements",
      source_url: DNR_LAYER,
      fetched_at: new Date().toISOString(),
      source_updated_at: sourceUpdatedAt,
      qualification: {
        bas_type: published.has("bas_type") ? "Boating Access Site" : null,
        layer: metadata.name,
        launch_status: "Open",
        statewide: true,
        stable_id: "facilityid, otherwise globalid/OBJECTID",
        excludes_reference_only: published.has("referenceonly") ? true : null,
        review_status_published: published.has("flag"),
        dnr_listed: "Open in the public DNR layer, facility review status not published",
        source_qualified: "blank DNR facility review flag",
        review_in_progress: "DNR InProgress means facility data review is still underway; the launch remains source-reported Open",
        withheld_review_status: "DNR Review Needed and unknown flag values",
        municipal_supplemental: "owner/operator source plus independently documented launch-specific location evidence"
      },
      fallback_used: false,
      count: unique.length,
      dnr_count: dnrLaunches.length,
      source_qualified_count: published.has("flag") ? unique.filter(x => x.verificationStatus === "source-qualified").length : null,
      review_in_progress_count: published.has("flag") ? unique.filter(x => x.verificationStatus === "dnr-review-in-progress").length : null,
      municipal_supplemental_count: unique.filter(x => x.verificationStatus === "municipal-source-qualified").length,
      great_lakes_count: unique.filter(x => x.waterScope === "great-lakes").length,
      inland_or_other_count: unique.filter(x => x.waterScope === "inland-or-other").length,
      facility_condition_counts: facilityConditionCounts,
      launches: unique,
    });
  } catch (error) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(502).json({
      error: "Authoritative launch data unavailable",
      detail: String(error?.message || error),
      fallback_used: false,
    });
  }
};

module.exports.dnrSource = { DNR_LAYER, publishedFields, sourceQuery, normalizeFeature, normalizeSupplemental, reviewStatus };
module.exports._test = { countyName, bareCounty, DNR_LAYER, WHERE, FIELDS, CONNECTING_WATERS, hasValue, optionalNumber, sourceId, reviewStatus, waterScope, eligibleAttributes, normalizeFeature, normalizeSupplemental, queryUrl };