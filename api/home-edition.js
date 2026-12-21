'use strict';
const { forHome } = require('../lib/growth/home-edition');

// One public edition per Michigan daypart. No selectors, visitor identity, source
// rows, diagnostics, scores or links from storage. Failure is a normal edition.
module.exports = async function homeEdition(req, res) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=600');
  if (req.method !== 'GET' || req.url?.includes('?')) return res.status(400).json({});
  let result;
  try {
    const { readGrowthSnapshot } = await import('../lib/growth/auto-ingest.mjs');
    result = forHome(await readGrowthSnapshot(), Date.now());
  } catch {
    result = forHome(null, Date.now());
  }
  return res.status(200).json({ slot: result.slot, picks: result.picks });
};
