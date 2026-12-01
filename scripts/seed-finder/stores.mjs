// Online seed stores the finder reads. `platform` picks the reader in harvest.mjs.
// Only stores whose public product data answered the 2026-12-01 probe are listed.
// Stores that block automated reads (Park Seed, Seed Savers Exchange, Strictly Medicinal)
// or publish no product feed (High Mowing, Southern Exposure, Fedco) are left out until a
// fair way to read them exists; the page says so.
export const STORES = [
  { id: 'baker-creek', name: 'Baker Creek', state: 'MO', base: 'https://www.rareseeds.com', platform: 'shopify', allHeirloom: true,
    // Seed counts are only on the product page ("SKU #TP101 · 25 seeds", meta "80 days, 25 seeds"),
    // not in the feed.
    pageSeedCount: [/\bSKU\b[^0-9]{0,6}[A-Z0-9-]{2,12}[^0-9]{1,12}([\d,]+)\s*seeds\b/i, /Min\.?\s*seed count:\s*([\d,]+)/i, /name="description"[^>]*content="[^"]*?\b([\d,]+)\s+seeds\b/i, /content="[^"]*?\b([\d,]+)\s+seeds\b[^"]*"[^>]*name="description"/i],
    pageDays: /content="[^"]*?\b(\d{2,3})\s+days,\s*[\d,]+\s+seeds/i },
  { id: 'johnnys', name: "Johnny's", state: 'ME', base: 'https://www.johnnyseeds.com', platform: 'johnnys',
    categories: { tomato: '/vegetables/tomatoes/', pepper: '/vegetables/peppers/', cucumber: '/vegetables/cucumbers/', bean: '/vegetables/beans/' } },
  { id: 'territorial', name: 'Territorial Seed', state: 'OR', base: 'https://territorialseed.com', platform: 'shopify' },
  { id: 'burpee', name: 'Burpee', state: 'PA', base: 'https://www.burpee.com', platform: 'shopify' },
  { id: 'botanical-interests', name: 'Botanical Interests', state: 'CO', base: 'https://www.botanicalinterests.com', platform: 'shopify' },
  { id: 'true-leaf', name: 'True Leaf Market', state: null, base: 'https://www.trueleafmarket.com', platform: 'shopify' },
  { id: 'seeds-now', name: 'Seeds Now', state: null, base: 'https://seedsnow.com', platform: 'shopify' },
  { id: 'urban-farmer', name: 'Urban Farmer', state: null, base: 'https://www.ufseeds.com', platform: 'shopify' },
  { id: 'migardener', name: 'MIgardener', state: 'MI', base: 'https://migardener.com', platform: 'shopify' },
  { id: 'pinetree', name: 'Pinetree Garden Seeds', state: 'ME', base: 'https://www.superseeds.com', platform: 'shopify' },
  { id: 'annies-heirloom', name: "Annie's Heirloom Seeds", state: 'MI', base: 'https://anniesheirloomseeds.com', platform: 'shopify', allHeirloom: true },
  { id: 'nature-and-nurture', name: 'Nature and Nurture Seeds', state: 'MI', base: 'https://natureandnurtureseeds.com', platform: 'shopify' },
  { id: 'sow-true', name: 'Sow True Seed', state: 'NC', base: 'https://sowtrueseed.com', platform: 'shopify' },
  { id: 'seeds-n-such', name: "Seeds 'n Such", state: 'GA', base: 'https://www.seedsnsuch.com', platform: 'shopify' },
  { id: 'nichols', name: 'Nichols Garden Nursery', state: 'OR', base: 'https://nicholsgardennursery.com', platform: 'shopify' },
  { id: 'siskiyou', name: 'Siskiyou Seeds', state: 'OR', base: 'https://www.siskiyouseeds.com', platform: 'shopify' },
  { id: 'select-seeds', name: 'Select Seeds', state: 'CT', base: 'https://www.selectseeds.com', platform: 'shopify' },
  { id: 'rohrer', name: 'Rohrer Seeds', state: 'PA', base: 'https://www.rohrerseeds.com', platform: 'shopify', resells: true },
  { id: 'adaptive-seeds', name: 'Adaptive Seeds', state: 'OR', base: 'https://www.adaptiveseeds.com', platform: 'woo' },
];

// Missing seed counts are filled from product pages for every crop, up to PAGE_ENRICH_LIMIT
// pages per store per week (about 10 minutes at the polite request pace in harvest.mjs).
export const PAGE_ENRICH_LIMIT = 1300;
