'use strict';

const { forTools } = require('../lib/growth/tools-edition');

// One cacheable public selection, never a queryable report. No user identity,
// scores, metrics, input URLs, or raw responses cross this boundary.
module.exports = async function toolsEdition(req, res) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=600');
  if (req.method !== 'GET' || req.url?.includes('?')) return res.status(400).json({});
  let edition;
  try {
    const { readGrowthSnapshot } = await import('../lib/growth/auto-ingest.mjs');
    edition = forTools(await readGrowthSnapshot(), Date.now());
  } catch {
    edition = forTools(null, Date.now());
  }
  const { slot, picks, more } = edition;
  return res.status(200).json({ slot, picks, more });
};
