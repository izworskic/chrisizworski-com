'use strict';
const { applyToolImage } = require('./tool-images.js');
const toolImages = require('./tool-shell-images.json');
const sitePolicyLinks = require('./site-policy-links');
const adsenseEligibility = require('./adsense-eligibility');

// Public HTML composition only. The owner remains responsible for tool content.
// Never forward upstream cookies or preview-host robots headers.
module.exports = function publicToolPage(source, transformHtml, { releaseHtml } = {}) {
  return async function handler(req, res) {
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.setHeader('Allow', 'GET, HEAD');
      return res.status(405).send('GET or HEAD only');
    }
    try {
      // A reviewed, immutable owner HTML release can be composed locally when
      // its deployment connection is unavailable. Other owner routes still fetch.
      let html = releaseHtml;
      if (typeof html !== 'string') {
        const upstream = await fetch(source, { signal: AbortSignal.timeout(8000) });
        if (!upstream.ok) throw new Error(`Owner returned ${upstream.status}`);
        if (!/text\/html/i.test(upstream.headers.get('content-type') || '')) throw new Error('Owner did not return HTML');
        html = await upstream.text();
      }
      if (!/<\/head>/i.test(html)) throw new Error('Owner did not return an HTML document');
      if (typeof transformHtml === 'function') html = transformHtml(html);
      const { addCreatorAttribution } = await import('./creator-attribution.mjs');
      const { consolidateIdentityLinks } = await import('./identity-links.mjs');
      const { creditTitle } = await import('./creator-title.mjs');
      const { creditMetadata } = await import('./creator-metadata.mjs');
      html = creditTitle(addCreatorAttribution(html));
      html = creditMetadata(applyToolImage(html, toolImages));
      html = consolidateIdentityLinks(sitePolicyLinks(adsenseEligibility.applyAdSettings(html, req.url || '')));
      // Rendering-layer coverage also protects independently deployed owners.
      const tags = [];
      if (!html.includes('G-Y5D2V2W7HN')) tags.push(`<script async src="https://www.googletagmanager.com/gtag/js?id=G-Y5D2V2W7HN"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','G-Y5D2V2W7HN');</script>`);
      if (tags.length) html = html.replace(/<\/head>/i, tags.join('\n') + '\n</head>');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
      return res.status(200).send(req.method === 'HEAD' ? '' : html);
    } catch {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(502).send('This tool is temporarily unavailable. Please try again shortly.');
    }
  };
};
