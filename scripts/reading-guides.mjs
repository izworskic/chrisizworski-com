import xPreview from '../lib/x-preview.js';
// Run after generated and imported guides have reached the public directory.
// A reader preview belongs in the head. Do not alter the live decision or its sources.
const origin = 'https://chrisizworski.com';
const esc = s => s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const feed = '<link rel="alternate" type="application/rss+xml" title="Tools and field guides by Chris Izworski" href="'+origin+'/tools/feed.xml">';

export function previewForGuide(html,{path,preview,alt,replace}) {
  const i=html.indexOf('</head>');
  const canonical=origin+path;
  let head=html.slice(0,i);
  if (i<0 || !head.includes('rel="canonical" href="'+canonical+'"') ||
      !preview.startsWith('https://') || !alt.trim()) throw Error('Check guide or canonical at '+path);
  const tags=[];
  function meta(attr,key,value,allowed=[]) {
    const matches=[...head.matchAll(new RegExp('<meta (?:property|name)="'+key+'" content="([^"]*)"[^>]*>','gi'))];
    if(matches.length>1) throw Error('Duplicate '+key+' on '+path);
    const expected=esc(value);
    if (!matches.length) tags.push('<meta '+attr+'="'+key+'" content="'+expected+'">');
    else {
      const [tag,raw]=matches[0];
      const old=raw.replaceAll('&amp;','&').replaceAll('&#x27;',"'").replaceAll('&#39;',"'").replaceAll('&quot;','"');
      if (old===value || raw===expected) return;
      if (!allowed.includes(old)) throw Error('Review changed '+key+' for '+path);
      head=head.replace(tag,()=>tag.replace('content="'+raw+'"',()=> 'content="'+expected+'"'));
    }
  }
  meta('property','og:image',preview,[replace]);
  meta('property','og:image:alt',alt);
  meta('name','twitter:card','summary_large_image',['summary']);
  const card = xPreview(canonical);
  meta('name','twitter:image',card?.image || preview,[replace,preview]);
  meta('name','twitter:image:alt',card?.alt || alt,[alt]);
  if(!head.includes('type="application/rss+xml"')) tags.push(feed);
  return head+(tags.length?'\n'+tags.join('\n')+'\n':'')+html.slice(i);
}

export function publishReadingGuides({read,write,inspect}) {
  for(const guide of JSON.parse(read('config/reading-guides.json'))) {
    if(!guide.preview) continue; // Routed tools publish in their own projects.
    const file=guide.file || 'public'+guide.path+(guide.path.endsWith('/')?'index.html':'');
    const src=read(file);
    const output=previewForGuide(src,guide);
    if(inspect && src!==output) throw Error('Guide preview missing on '+guide.path);
    if(!inspect && src!==output) write(file,output);
  }
}
