'use strict';
// Scheduled Mackinac Bridge Authority check (vercel.json: "/api/mackinac-watch?action=cron", every 5 minutes).
// The background Web Push watch that also lived here was removed in Dec 2026; its former actions answer
// 410 Gone so an old cached page gets a clear answer instead of a silent failure.
const crypto = require('crypto');
const watch = require('../lib/mackinac-watch');

function json(res, status, body) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  return res.status(status).json(body);
}
function cronAuthorized(req) {
  const secret = process.env.CRON_SECRET || '';
  const provided = String(req.headers?.authorization || '');
  const expected = 'Bearer ' + secret;
  if (!secret || provided.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
}
const RETIRED_ACTIONS = new Set(['vapid-key', 'subscribe', 'unsubscribe', 'status']);

module.exports = async function handler(req, res) {
  const action = String(Array.isArray(req.query?.action) ? req.query.action[0] : req.query?.action || '');
  if (req.method === 'GET' && action === 'cron') {
    if (!cronAuthorized(req)) return json(res, 401, { ok: false, code: 'unauthorized' });
    try {
      const outcome = await watch.runCron();
      console.log(JSON.stringify({ event: 'mackinac-watch-cron', ...outcome }));
      return json(res, outcome.ok ? 200 : 503, outcome);
    } catch (err) {
      console.error(JSON.stringify({ event: 'mackinac-watch-cron-error', error: String(err?.message || err) }));
      return json(res, 503, { ok: false, code: 'temporarily-unavailable' });
    }
  }
  if (RETIRED_ACTIONS.has(action)) {
    return json(res, 410, { ok: false, code: 'push-watch-removed', message: 'Background bridge alerts were removed. Page alerts work while the tool is open.' });
  }
  res.setHeader('Allow', 'GET');
  return json(res, 404, { ok: false, code: 'unknown-action' });
};
