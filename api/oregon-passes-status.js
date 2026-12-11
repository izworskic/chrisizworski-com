const { fetchOregonPassesStatus } = require('../lib/oregon-passes.cjs');

module.exports = async function handler(req, res) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = await fetchOregonPassesStatus();
    res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=1200');
    return res.status(200).json(body);
  } catch {
    res.setHeader('Cache-Control', 'public, s-maxage=60');
    return res.status(502).json({
      operationalAuthority: 'Oregon DOT TripCheck',
      error: 'Live NWS Oregon pass weather is temporarily unavailable.',
    });
  }
};
