// Compare static routes and freshness in isolated Foundry snapshots.
// This checks the handoff URL only. Inspect the operator's selection separately.
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(process.argv[process.argv.indexOf('--source-root')+1]);
const read = slug => fs.readFileSync(path.join(root,'public',slug,'index.html'),'utf8');
const hub = read('st-lawrence-seaway'), local = read('eisenhower-lock');
const C = require(path.join(root,'public/assets/seaway-core.js'));
const cases = [];
function check(id,passed,observed){cases.push({id,passed,observed:String(observed)});}
const order = id => 'href="https://seaway-greatlakes.com/vessel-transit/order-of-turn?LocationId='+id+'"';
const found = [2305,2950,3730,3775,4690,4765,5260].filter(id=>hub.includes(order(id)));
check('hub',found.length===7,found.length+' named queue destinations');
const ike = local.indexOf(order(4765));
check('local',ike>=0,'Eisenhower order link offset '+ike);
const map = hub.indexOf('id="seawayMap"'), journey = hub.indexOf('id="journey"');
check('map',map>=0 && map<journey,'Map offset '+map+', journey offset '+journey);
const ships = C.visible([{mmsi:'316123456',seen:'2026-12-15T14:00:00Z',lat:44.98,lon:-74.85}],'all','','all',Date.parse('2026-12-15T14:31:00Z'));
check('expiry',!ships.length,ships.length+' stale reports shown');
const places = ['Seaway Visitor Center','Iroquois Point'].filter(name=>hub.includes('Google Maps directions to '+name));
check('shore',places.length===2,places.join(', '));
console.log(JSON.stringify({cases}));
