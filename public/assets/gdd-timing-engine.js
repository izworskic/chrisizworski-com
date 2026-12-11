((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GddTimingEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  const MILESTONES = [
    { id: 'crabgrass_germination', name: 'Crabgrass Germination Begins', minGdd: 100, maxGdd: 200, tip: 'Apply crabgrass pre-emergent before 100–150 GDD50 if 5-day soil approaches 50–55°F.' },
    { id: 'spring_broadleaf_weeds', name: 'Dandelion & Spring Broadleaf Flush', minGdd: 200, maxGdd: 350, tip: 'Dandelion seedheads and clover flush strongly between 200 and 350 GDD50.' },
    { id: 'preventative_grub_control', name: 'Preventative White Grub Control', minGdd: 450, maxGdd: 650, tip: 'Season-long preventative grub products (chlorantraniliprole / imidacloprid) prime just ahead of summer beetle egg hatch.' },
    { id: 'japanese_beetle_adults', name: 'Japanese Beetle Adult Emergence', minGdd: 900, maxGdd: 1200, tip: 'Peak adult beetle feeding on ornamentals and turf egg-laying typically peaks around 950–1,200 GDD50.' },
    { id: 'late_summer_curative_grubs', name: 'Late-Summer Curative Grub Window', minGdd: 1400, maxGdd: 1800, tip: 'Early-instar grubs hatch near soil surface late July–August; scout thin turf patches before fall overseeding.' },
  ];

  function dailyGdd(hiF, loF, baseF = 50) {
    if (typeof hiF !== 'number' || typeof loF !== 'number' || !Number.isFinite(hiF) || !Number.isFinite(loF)) return 0;
    const avg = (hiF + loF) / 2;
    return Math.round(Math.max(0, avg - baseF) * 10) / 10;
  }

  function classifyGddMilestones(ytdGdd50 = 0, projected7dGdd50 = 0) {
    const cur = Math.max(0, Number(ytdGdd50) || 0);
    const proj = Math.max(cur, Number(projected7dGdd50) || cur);
    return MILESTONES.map((m) => {
      let status = 'UPCOMING';
      if (cur > m.maxGdd) status = 'PASSED';
      else if (proj >= m.minGdd) status = 'ACTIVE_WINDOW';
      return { ...m, status };
    });
  }

  return {
    MILESTONES,
    dailyGdd,
    classifyGddMilestones,
  };
});
