// One useful next decision, chosen by an editor. Resolve the destination in the
// same registry as the directory. A related picture or script is not a link.
import {inspectVisibleHtml} from '../lib/creator-attribution.mjs';

const gazette = 'the Great Lakes Gazette';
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
  ['rocket-vandenberg-viewing',['rocket-launch-usa','If the California date slips, check the ','U.S. launch schedule',' for the next listed window.']],
  // A ship watch times one passage. The Gazette is the daily report for the rest of the fleet.
  ['detroit-freighters',['gazette','Once your ship clears the Detroit River, read ',gazette,' for the day’s freighter movements across the lakes.']],
  ['st-clair-river-ships',['gazette','Once your ship passes Port Huron, read ',gazette,' for the day’s freighter movements across the lakes.']],
  ['saginaw-river-ship-watch',['gazette','Once your ship leaves the Saginaw River, read ',gazette,' for the day’s freighter movements across the lakes.']],
  ['calumet-river-watch',['gazette','Once your ship leaves the Calumet River, read ',gazette,' for the day’s freighter movements across the lakes.']],
  ['cuyahoga-river-watch',['gazette','Once your ship clears the Cuyahoga, read ',gazette,' for the day’s freighter movements across the lakes.']],
  ['toledo-freighter-watch',['gazette','Once your ship leaves the Maumee River, read ',gazette,' for the day’s freighter movements across the lakes.']],
  ['rogers-city-freighter-watch',['gazette','Once your ship leaves Rogers City, read ',gazette,' for the day’s freighter movements across the lakes.']],
  ['thunder-bay-freighter-watch',['gazette','Once your ship leaves Thunder Bay, read ',gazette,' for the day’s freighter movements across the lakes.']],
  ['hamilton-freighter-watch',['gazette','Once your ship clears the Burlington Canal, read ',gazette,' for the day’s freighter movements across the lakes.']],
  ['milwaukee-freighter-watch',['gazette','Once your ship leaves Milwaukee, read ',gazette,' for the day’s freighter movements across the lakes.']],
  ['green-bay-freighter-watch',['gazette','Once your ship leaves the Fox River, read ',gazette,' for the day’s freighter movements across the lakes.']],
  ['sturgeon-bay-ship-watch',['gazette','Once your ship clears Sturgeon Bay, read ',gazette,' for the day’s freighter movements across the lakes.']],
  ['mackinac-bridge-ship-watch',['gazette','Once your ship passes under the Mackinac Bridge, read ',gazette,' for the day’s freighter movements across the lakes.']],
  ['two-harbors-ore-dock',['gazette','Once your ship leaves the Two Harbors docks, read ',gazette,' for the day’s freighter movements across the lakes.']],
  ['marquette-ore-dock',['gazette','Once your ship leaves the Marquette ore dock, read ',gazette,' for the day’s freighter movements across the lakes.']],
  ['welland-canal',['gazette','Once your ship leaves the Welland Canal, read ',gazette,' for the day’s freighter movements across the lakes.']],
  ['st-lawrence-seaway',['gazette','Following a ship upbound for the Great Lakes? Read ',gazette,' for the day’s freighter movements on the lakes.']],
  ['eisenhower-lock',['gazette','Following a ship upbound for the Great Lakes? Read ',gazette,' for the day’s freighter movements on the lakes.']],
  ['thousand-islands-ships',['gazette','Following a ship upbound for the Great Lakes? Read ',gazette,' for the day’s freighter movements on the lakes.']]
]);

export function connect(html, id, registry) {
  const entry = followUps.get(id);
  if (!entry) return html;
  const [to,before,label,after] = entry;
  const href = registry.tools.find(tool=>tool.id===to)?.canonical;
  if (!href?.startsWith('https://') || !registry.relationships.some(r=>r.from===id && r.to===to))
    throw new Error('Check related destination '+id+' to '+to);
  // The collapsed site menu repeats the same sections on every page. A menu
  // entry is not a next step written for this reader, so it does not count.
  const {anchors}=inspectVisibleHtml(html.replace(/<div class="ci-more">[\s\S]*?<\/div>/,''));
  const {closingTags}=inspectVisibleHtml(html);
  const near = url => url.split('#')[0].replace(/\/$/,'');
  if (anchors.some(a=>{
    try {return near(new URL(a.href,'https://chrisizworski.com/').href)===near(href);} catch {return false;}
  })) return html;
  const short = href.replace('https://chrisizworski.com/','/');
  const esc = s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const footers = closingTags.filter(t=>t.tag==='footer');
  const picture = html.match(/<figure data-tool-picture\b[\s\S]*?<\/figure>/);
  // Without a tool picture, the sentence goes above the footer, never inside it.
  const footer = footers.length===1 ? html.lastIndexOf('<footer',footers[0].index) : -1;
  const at = picture ? picture.index+picture[0].length :
    (footer>=0 ? footer : closingTags.find(t=>t.tag==='body')?.index);
  if(at===undefined) throw Error('No end of page for '+id);
  const line = '<p data-reader-next style="max-width:38rem;margin:1.25rem auto;padding:0 1rem;font:1rem/1.55 system-ui">'+
    esc(before)+'<a style="color:inherit;text-decoration:underline" href="'+esc(short)+'">'+esc(label)+'</a>'+esc(after)+'</p>';
  return html.slice(0,at)+'\n'+line+'\n'+html.slice(at);
}
