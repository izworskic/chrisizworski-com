// Tool-neutral sharing. Only a tool's public route and explicitly supplied state
// enter links. Never inherit the current query, hash, referrer or storage.
(function(root){
  'use strict';
  const origin='https://chrisizworski.com';
  function url(path,state) {
    if (!/^\/(?:[a-z0-9-]+\/)+$/.test(path)) throw Error('Expected a local tool route');
    const link=new URL(path,origin);
    const hash=new URLSearchParams();
    for(const [key,v] of Object.entries(state)) {
      if (!/^[a-z][a-z0-9_-]{0,24}$/.test(key) || typeof v!=='string' || !v || v.length>100 || /[<>\x00-\x1f]/.test(v))
        throw Error('Invalid public state');
      hash.set(key,v);
    }
    link.hash=hash.toString();
    return link.href;
  }
  function escape(s){return s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');}
  function embed(path,state,title,height=300){
    if (!path.startsWith('/embed/') || !Number.isInteger(height) || height<150 || height>900) throw Error('Invalid widget');
    return '<iframe src="'+escape(url(path,state))+'" width="100%" height="'+height+'" title="'+escape(title)+'" loading="lazy" referrerpolicy="no-referrer" style="border:0"></iframe>';
  }
  async function copy(value,field) {
    try { await navigator.clipboard.writeText(value); return true; }
    catch { field.hidden=false; field.value=value; field.focus(); field.select(); return false; }
  }
  async function send(details,field) {
    if (navigator.share) {
      try { await navigator.share(details); return 'shared'; }
      catch (e) { if(e.name==='AbortError') return 'cancelled'; }
    }
    return (await copy(details.url,field))?'copied':'manual';
  }
  // A dated, local-only picture. A tool supplies its own illustration and copy.
  function card({label,title,answer,detail,dated,paint,footer}) {
    const canvas=document.createElement('canvas');
    canvas.width=1200; canvas.height=630;
    const c=canvas.getContext('2d');
    c.fillStyle='#12304a'; c.fillRect(0,0,1200,630);
    if(paint){ c.save(); paint(c,1200,630); c.restore(); }
    function line(s,y,px,serif=false,color='#fff'){
      const font=()=>{c.font='bold '+px+'px '+(serif?'Georgia,serif':'Arial,sans-serif')};
      font();
      while(c.measureText(s).width>1080 && px>25){px--;font();}
      c.fillStyle=color; c.fillText(s,60,y,1080);
    }
    line(label,78,32,false,'#ffe1a2'); line(title,188,88,true);
    line(answer,298,68); line(detail,365,36); line(dated,436,29);
    line(footer||'chrisizworski.com',579,28);
    return canvas;
  }
  function download(canvas,file){
    const a=document.createElement('a');
    a.href=canvas.toDataURL('image/png'); a.download=file; a.click();
  }
  const api={url,embed,copy,send,card,download};
  if(typeof module==='object' && module.exports) module.exports=api;
  else root.ToolShareV1=Object.freeze(api);
})(globalThis);
