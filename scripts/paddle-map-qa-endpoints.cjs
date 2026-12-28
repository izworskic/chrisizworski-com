'use strict';

// Live browser QA must exercise the same named public float after the DNR
// republishes its identifiers. Resolve by exact name, waterbody, public status
// and geography; reject ambiguity, source mismatch or loss of the first leg.
function resolveQaEndpoints(sites, floats) {
  if (sites.schema !== 'paddle-sites/v1' || floats.schema !== 'paddle-floats/v1' ||
      !sites.generatedAt || sites.generatedAt !== floats.generatedAt ||
      !Array.isArray(sites.sites) || !floats.floats) {
    throw new Error('Paddle QA catalogs are missing or from different generations');
  }
  const endpoint = (name, lat, lon, parking) => {
    const matches = sites.sites.filter(s =>
      s.name === name && s.water?.name === 'Au Sable River' &&
      s.publicAccess === 'yes' && s.sources?.includes('dnr') &&
      s.putIn === true && s.takeOut === true &&
      Number.isFinite(s.lat) && Number.isFinite(s.lon) &&
      Math.abs(s.lat - lat) <= 0.005 && Math.abs(s.lon - lon) <= 0.005 &&
      s.details?.carParking === parking);
    if (matches.length !== 1 || !matches[0].id) {
      throw new Error('Paddle QA expected exactly one confirmed endpoint: ' + name);
    }
    return matches[0].id;
  };
  const keystone = endpoint('Keystone Landing State Forest Campground', 44.66572, -84.62174, 3);
  const stephans = endpoint('Stephans Bridge', 44.67906, -84.57351, 6);
  const float = floats.floats[keystone];
  if (float?.river !== 'Au Sable River' || float.legs?.[0]?.to !== stephans ||
      !(float.legs[0].km > 0) || !Array.isArray(float.legs[0].hazards) ||
      float.legs[0].hazards.length) {
    throw new Error('Paddle QA expected direct Keystone–Stephans first leg in the live catalog');
  }
  return { keystone, stephans };
}

module.exports = { resolveQaEndpoints };
