// One useful next decision, chosen by an editor. Resolve the destination in the
// same registry as the directory. A related picture or script is not a link.
import {inspectVisibleHtml} from '../lib/creator-attribution.mjs';

export const followUps = new Map([
  ['boat-launches',['saginaw-bay','Launching on Saginaw Bay? Compare the ramp you picked with the ','wind on each shore','.']],
  ['michigan-ice',['saginaw-bay','For a second look at open water, check the ','Saginaw Bay wind and fishing report','. Wind and satellite views cannot establish ice thickness.']],
  ['manistee-field-map',['ausable-field-map','Comparing rivers for a trip? Open the ','Au Sable field map',' and mark a second put-in before you choose a shuttle.']],
  ['great-lakes-buoys',['shorefeel','A buoy can be miles offshore. Compare its reading with the ','water temperature near the beach',' you plan to visit.']],
  ['ship-tracker',['st-lawrence-seaway','Once a ship leaves Lake Ontario heading east, use the ','St. Lawrence Seaway tracker',' to follow its next passage.']],
  ['rideau-canal',['st-lawrence-seaway','At Kingston, switch from canal planning to ','ship traffic on the St. Lawrence','.']],
  ['duluth-canal-park',['split-rock-lighthouse-visit','Driving up the North Shore after a ship comes through? Check ','Split Rock Lighthouse visiting hours',' before leaving Duluth.']],
  ['gooseberry-falls',['split-rock-lighthouse-visit','If you have time for a second stop on Highway 61, check ','what’s open at Split Rock Lighthouse','.']],
  ['sleeping-giant-provincial-park',['lake-superior-provincial-park','Continuing around the lake? Compare the Thunder Bay stops with ','Lake Superior Provincial Park on the eastern shore','.']],
  ['michigan-snow-totals',['xc-live','Fresh snow and a groomed track can be a day apart. Check ','the latest cross-country trail reports',' before loading the skis.']],
  ['frozen-michigan',['frozen-lighthouse-watch','Photographing the lakeshore? Compare ','lighthouse ice conditions',' before choosing a shore viewpoint.']],
  ['epic-ikon-pass',['national-snow','Once you know your pass is valid, compare ','regional snowpack',' with the resort’s own trail report.']],
  ['winter-eagle-watching',['waterfowl-freeze-line','When a bay freezes, look for the remaining open water on the ','waterfowl freeze map','.']],
  ['shed-antler-search',['michigan-snow-totals','See how much ','new snow fell nearby',' since your last walk. A fresh layer can hide an antler.']],
  ['planting-calendar',['tomato-planting','Have tomato seedlings ready? Check ','when to transplant tomatoes in Michigan',' before moving them outside.']],
  ['tomato-planting',['seed-finder','For next season, ','compare seed sources',' while the variety name is still on the plant tag.']],
  ['soil-temperature',['national-planting','Planting beyond Michigan? Match your soil reading to the ','planting calendar for your location','.']],
  ['leafcutter-bees',['bloom-tracker','To see what may be flowering nearby, check the ','Michigan bloom tracker',' before your next garden walk.']],
  ['michigan-garden-pest-watch',['national-garden-water','If the leaves are wilting, compare recent rain with the ','garden watering estimate',' before assuming an insect caused the damage.']],
  ['flight-tracker',['nyc-crossing','Picking someone up at a New York airport? Compare the ','bridge and tunnel options',' once the arrival time settles.']],
  ['rocket-vandenberg-viewing',['rocket-launch-usa','If the California date slips, check the ','U.S. launch schedule',' for the next listed window.']]
]);

export function connect(html, id, registry) {
  const entry = followUps.get(id);
  if (!entry) return html;
  const [to,before,label,after] = entry;
  const href = registry.tools.find(tool=>tool.id===to)?.canonical;
  if (!href?.startsWith('https://') || !registry.relationships.some(r=>r.from===id && r.to===to))
    throw new Error('Check related destination '+id+' to '+to);
  const {anchors,closingTags}=inspectVisibleHtml(html);
  const near = url => url.split('#')[0].replace(/\/$/,'');
  if (anchors.some(a=>{
    try {return near(new URL(a.href,'https://chrisizworski.com/').href)===near(href);} catch {return false;}
  })) return html;
  const short = href.replace('https://chrisizworski.com/','/');
  const esc = s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const footers = closingTags.filter(t=>t.tag==='footer');
  const picture = html.match(/<figure data-tool-picture\b[\s\S]*?<\/figure>/);
  const at = picture ? picture.index+picture[0].length :
    (footers.length===1 ? footers[0].index : closingTags.find(t=>t.tag==='body')?.index);
  if(at===undefined) throw Error('No end of page for '+id);
  const line = '<p data-reader-next style="max-width:38rem;margin:1.25rem auto;padding:0 1rem;font:1rem/1.55 system-ui">'+
    esc(before)+'<a style="color:inherit;text-decoration:underline" href="'+esc(short)+'">'+esc(label)+'</a>'+esc(after)+'</p>';
  return html.slice(0,at)+'\n'+line+'\n'+html.slice(at);
}
