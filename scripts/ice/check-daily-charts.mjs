// Offline replay of the original USNIC products against independent point extractions.
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {readChart,readDoc} from '../../lib/michigan-ice/daily-charts.mjs';

const folder=process.argv[2];
if(!folder)throw Error('Supply a folder of Great Lakes MMDDYYYY.kmz files. See scripts/ice/WATERS.md.');
const expected=JSON.parse(await readFile(new URL('../../tests/fixtures/michigan-ice-daily.json',import.meta.url)));
let total=0;
for(const [date,waters] of Object.entries(expected)){
  const [year,month,day]=date.split('-');
  const packet=readChart(readDoc(await readFile(join(folder,month+day+year+'.kmz'))));
  assert.equal(packet.date,date);
  const codes=Object.fromEntries(Object.entries(packet.waters).map(([id,record])=>[id,record.codes]));
  assert.deepEqual(codes,waters,date);
  const points=Object.values(codes).flat();
  total+=points.length;
  console.log(date,points.length,'matched, including',points.filter(code=>code===null).length,'gaps');
}
console.log(total,'point comparisons passed');
