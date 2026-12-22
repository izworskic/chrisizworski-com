// Update only individually verified garden studies. No pixel re-encoding.
// Refuse unknown revisions, metadata or signatures. Never scan-and-tag a directory.
import { crc32 } from 'node:zlib';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

export const studies = [
  ['009', 'Capillary mat under a cell pack', 'baa321fe95b26b6eeebc030fd3fe576dc85c066b'],
  ['010', 'Seed tray under a grow light', '22e77110d3ca4e9e5b90dc385fd907c256a5ddfe'],
  ['011', 'Slicing tomato from packet to cutting board', 'c609171aac048a16a1795efd9b5311df32d667d3'],
  ['015', 'Sunflower seed study', '17866cca5edd1e254703af315848e93ca7f3d331'],
  ['016', 'Watermelon and wedge', 'ed45d39a49b63f6bada86b771679a69a898dd766'],
  ['153', 'Freighter View Farms ship and raised beds', 'e9439103e05c8bf8bafb5b1f5ac40bf41a21eb46'],
  ['155', 'Carrot harvest in a monochrome kitchen', '20301950554d1684d2ee1430090e7578b7a55a13']
];
export const albumURL = 'https://chrisizworski.com/chris-izworski-photos/';
export const artCredit = id => (id === '155' ? 'AI-assisted color study' : 'AI-generated illustration') +
  ' · Art direction by Chris Izworski';

function packet(id, title) {
  assert.ok(!/[&<>]/.test(title));
  const source = id === '155' ? 'compositeSynthetic' : 'trainedAlgorithmicMedia';
  return Buffer.from('<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
    '<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/">' +
    '<dc:title><rdf:Alt><rdf:li xml:lang="x-default">' + title + '</rdf:li></rdf:Alt></dc:title>' +
    '<dc:contributor><rdf:Bag><rdf:li>Chris Izworski</rdf:li></rdf:Bag></dc:contributor>' +
    '<photoshop:Credit>' + artCredit(id) + '</photoshop:Credit><dc:source>' + albumURL + '#frame-' + id + '</dc:source>' +
    '<Iptc4xmpExt:DigitalSourceType>http://cv.iptc.org/newscodes/digitalsourcetype/' + source + '</Iptc4xmpExt:DigitalSourceType>' +
    '</rdf:Description></rdf:RDF></x:xmpmeta>');
}

function segment(bytes, xml) {
  if (bytes.readUInt32BE() === 0x89504e47) {
    assert.equal(bytes.toString('ascii', 12, 16), 'IHDR');
    const data = Buffer.concat([Buffer.from('iTXtXML:com.adobe.xmp\0\0\0\0\0'), xml]);
    const size = Buffer.alloc(4), checksum = Buffer.alloc(4);
    size.writeUInt32BE(data.length - 4);
    checksum.writeUInt32BE(crc32(data));
    return [33, Buffer.concat([size, data, checksum])];
  }
  assert.equal(bytes.readUInt32BE(), 0xffd8ffe0);
  const data = Buffer.concat([Buffer.from('http://ns.adobe.com/xap/1.0/\0'), xml]);
  const head = Buffer.from([255, 225, 0, 0]);
  head.writeUInt16BE(data.length + 2, 2);
  return [4 + bytes.readUInt16BE(4), Buffer.concat([head, data])];
}

export function checkArt(entries, write = false) {
  let count = 0;
  for (const [id, title, original] of studies) {
    const item = entries.find(e => e.url === albumURL + '#frame-' + id);
    assert.equal(item.creditText, artCredit(id));
    assert.equal(item.contributor['@id'], 'https://chrisizworski.com/#person');
    for (const url of [item.contentUrl, item.sameAs].filter(Boolean)) {
      assert.match(url, /^https:\/\/chrisizworski\.com\/assets\/garden\/[a-z0-9-]+\.(?:jpg|png)$/);
      const file = new URL('../public' + new URL(url).pathname, import.meta.url);
      const bytes = readFileSync(file);
      const [pos, tag] = segment(bytes, packet(id, title));
      const done = bytes.subarray(pos, pos + tag.length).equals(tag);
      const left = bytes.subarray(0, pos), right = bytes.subarray(pos + (done ? tag.length : 0));
      const digest = createHash('sha1').update('blob ' + (left.length + right.length) + '\0').update(left).update(right).digest('hex');
      assert.equal(digest, original, 'Review changed source ' + id);
      if (!done && write) writeFileSync(file, Buffer.concat([left, tag, right]));
      else assert.ok(done, 'Missing exact public credit for ' + id);
      count++;
    }
  }
  return count;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const html = readFileSync(new URL('../public/chris-izworski-photos/index.html', import.meta.url), 'utf8');
  const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
  const entries = graph.find(n => n['@type'] === 'ImageGallery').hasPart.flatMap(p => p.image);
  console.log('Checked garden illustrations and aliases', checkArt(entries, process.argv.includes('--write')));
}
