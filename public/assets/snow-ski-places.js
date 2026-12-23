// Approximate planning points only. Never interpret a snowfall report as a trail or lift report.
// Downhill: lib/michigan-ski/resorts.js, excluding Garland Nordic.
// XC: Michigan TRAILS in izworskic/xcski dist/index.html at 7751212bdf6550d73169e378e7f4afee184ad014.
// Trail paths checked against all 61 generated /trails/{id}/ pages. [id, name, latitude, longitude]
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./snow-totals-core.js'));
  else if (root.SnowCore) root.SnowSki = factory(root.SnowCore);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';
  var downhill = [
    ["boyne-mountain","Boyne Mountain",45.163,-84.93],
    ["the-highlands","The Highlands (formerly Boyne Highlands)",45.47,-84.935],
    ["crystal-mountain","Crystal Mountain",44.52,-85.992],
    ["nubs-nob","Nub's Nob",45.47,-84.9],
    ["shanty-creek","Shanty Creek (Schuss Mountain)",44.948,-85.144],
    ["caberfae-peaks","Caberfae Peaks",44.245,-85.72],
    ["treetops","Treetops Resort",45.026,-84.596],
    ["mt-holly","Mt. Holly",42.83,-83.595],
    ["pine-knob","Pine Knob",42.745,-83.378],
    ["alpine-valley","Alpine Valley",42.648,-83.514],
    ["cannonsburg","Cannonsburg",43.055,-85.5],
    ["mt-bohemia","Mount Bohemia",47.39,-88.02],
    ["marquette-mountain","Marquette Mountain",46.501,-87.423],
    ["big-powderhorn","Big Powderhorn",46.506,-90.087],
    ["snowriver","Snowriver Mountain Resort",46.504,-89.969],
    ["ski-brule","Ski Brule",46.025,-88.702],
    ["porcupine-mountains","Porcupine Mountains Winter Sports Complex",46.815,-89.63]
  ];
  var nordic = [
    ["forbush","Forbush Corner Nordic",44.7857,-84.6975],
    ["hanson","Hanson Hills Recreation Area",44.651,-84.755],
    ["hartwick","Hartwick Pines State Park",44.7405,-84.66],
    ["xchq","Cross Country Ski Headquarters",44.4345,-84.673],
    ["tisdale","Tisdale Triangle Pathway",44.499,-84.58],
    ["wakeley","Wakeley Lake",44.641,-84.483],
    ["mason","Mason Tract Pathway",44.633,-84.47],
    ["aspen","Aspen Park",45.021,-84.68],
    ["pinebaron","Pine Baron Pathway",45.014,-84.793],
    ["treetops","Treetops Resort",45.033,-84.622],
    ["groen","Louis M. Groen Nature Preserve",44.993,-84.464],
    ["shinglemill","Shingle Mill Pathway",45.157,-84.534],
    ["warnercreek","Warner Creek Pathway",45.064,-84.908],
    ["vasa","Vasa Pathway",44.728,-85.47],
    ["timberridge","Timber Ridge Nordic Center",44.7135,-85.523],
    ["hickory","Hickory Hills",44.756,-85.664],
    ["muncie","Muncie Lakes Pathway",44.657,-85.462],
    ["palmer","Palmer Woods Forest Reserve",44.858,-85.92],
    ["sbht","Sleeping Bear Heritage Trail",44.8814,-86.043],
    ["alligator","Alligator Hill",44.888,-86.008],
    ["oldindian","Old Indian Trail",44.708,-86.186],
    ["shanty","Shanty Creek",44.937,-85.195],
    ["crystal","Crystal Mountain",44.518,-85.993],
    ["betsie","Betsie Valley Pathway",44.529,-85.937],
    ["bigm","Big M Recreation Area",44.24,-86.035],
    ["mackenzie","MacKenzie Trail",44.245,-85.719],
    ["cadillacpath","Cadillac Pathway",44.282,-85.36],
    ["highlands","The Highlands Cross Country Center",45.468,-84.934],
    ["nubs","Nub's Nob Cross Country Trails",45.47,-84.903],
    ["avalanche","Avalanche Preserve",45.204,-85.014],
    ["wildwood","Wildwood Hills Pathway",45.362,-84.673],
    ["losttamarack","Lost Tamarack Pathway",45.292,-84.67],
    ["springbrook","Spring Brook Pathway",45.207,-84.828],
    ["petoskeysp","Petoskey State Park",45.402,-84.903],
    ["ncmc","NCMC Natural Area",45.36,-84.95],
    ["blackmtn","Black Mountain Recreation Area",45.448,-84.135],
    ["ocqueoc","Ocqueoc Falls Pathway",45.396,-84.057],
    ["clearlake","Clear Lake and Sinkholes",45.133,-84.173],
    ["norway","Norway Ridge Pathway",45.021,-83.524],
    ["chippewa","Chippewa Hills Pathway",44.856,-83.728],
    ["eaglerun","Eagle Run Trail",44.648,-84.133],
    ["corsair","Corsair Trail System",44.34,-83.635],
    ["highbanks","Highbanks Trail",44.436,-83.543],
    ["rifleriver","Rifle River Recreation Area",44.411,-84.025],
    ["wilderness","Wilderness State Park",45.742,-84.9],
    ["algonquin","Algonquin Ski Trail",46.479,-84.39],
    ["pinebowl","Pine Bowl Pathway",46.245,-84.43],
    ["sanddunes","Sand Dunes Ski Trail",46.006,-85.026],
    ["huronmeadows","Huron Meadows Metropark",42.48102,-83.77325],
    ["kensington","Kensington Metropark",42.55508,-83.63753],
    ["stonycreek","Stony Creek Metropark",42.72948,-83.09049],
    ["pigeoncreek","Pigeon Creek Park",42.935857,-86.095099],
    ["muskegonluge","Muskegon Luge Adventure Sports Park",43.2627,-86.35403],
    ["valleyspur","Valley Spur",46.36306,-86.69944],
    ["noque","Forestville and Noque Trail",46.58252,-87.47896],
    ["alqua","Al Quaal Recreation Area",46.511944,-87.662222],
    ["michigantech","Michigan Tech Trails",47.107689,-88.552457],
    ["swedetown","Swedetown Trails",47.23818,-88.46487],
    ["abr","ABR Trails",46.447,-90.122],
    ["wolverine","Wolverine Nordic Ski Trails",46.49032,-90.11478],
    ["porkies","Porcupine Mountains Wilderness State Park",46.7811,-89.6807]
  ];
  function nearest(point, entries, kind) {
    var best = null;
    entries.forEach(function (item) {
      var miles = C.milesBetween(point.lat, point.lon, item[2], item[3]);
      if (miles <= 40 && (!best || miles < best.miles)) {
        best = { kind: kind, name: item[1], miles: miles, url: kind === 'hill'
          ? '/michigan-ski-hills/?hill=' + item[0] + '#myHills'
          : 'https://xcski.chrisizworski.com/trails/' + item[0] + '/' };
      }
    });
    return best;
  }
  function options(point, places) {
    if (!point || point.kind === 'c' || !Number.isFinite(point.lat) || !Number.isFinite(point.lon)) return [];
    // Several municipalities share a name. Don't select one silently.
    if (point.kind !== 'p' || !point.name || !places || places.filter(function (p) {
      return p[3] === point.kind && C.normName(p[0]) === C.normName(point.name);
    }).length !== 1) return [];
    return [nearest(point, downhill, 'hill'), nearest(point, nordic, 'xc')].filter(Boolean);
  }
  return {options: options, downhill: downhill, nordic: nordic};
});
