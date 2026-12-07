(function () {
  'use strict';
  const by = id => document.getElementById(id);
  const carousel = by('bridge-camera-carousel');
  const sources = by('bridge-camera-sources');
  if (!carousel || !sources) return;
  const select = by('bridge-camera-select');
  const frame = by('bridge-camera-frame');
  const status = by('bridge-camera-status');
  const position = by('bridge-camera-position');
  const official = by('bridge-camera-official');
  const load = by('bridge-camera-load');
  const cameras = [...sources.querySelectorAll('a[data-camera-image]')];
  if (!cameras.length || !select || !frame || !status || !position || !official || !load) return;
  let index = 0, started = false, generation = 0;
  let timeout, observer;
  cameras.forEach((camera, n) => {
    const option = new Option(camera.textContent.trim(), String(n));
    select.add(option);
  });
  function update() {
    const camera = cameras[index];
    select.value = String(index);
    position.textContent = 'View ' + (index + 1) + ' of ' + cameras.length;
    official.href = camera.href;
    official.textContent = 'Open this view on the Bridge Authority site ↗';
  }
  function show() {
    started = true;
    observer?.disconnect();
    const id = ++generation;
    clearTimeout(timeout);
    const camera = cameras[index];
    const img = new Image(1280, 720);
    img.alt = 'Bridge Authority camera still: ' + camera.textContent.trim();
    img.decoding = 'async';
    img.hidden = true;
    frame.hidden = false;
    frame.setAttribute('aria-busy', 'true');
    frame.replaceChildren(img);
    load.setAttribute('aria-disabled', 'true');
    status.textContent = 'Loading the selected camera…';
    const finish = ok => {
      if (id !== generation) return;
      generation++;
      clearTimeout(timeout);
      frame.removeAttribute('aria-busy');
      load.removeAttribute('aria-disabled');
      frame.hidden = !ok;
      img.hidden = !ok;
      load.textContent = ok ? 'Refresh image' : 'Try again';
      status.textContent = ok
        ? 'Official still image. Check the timestamp printed on it.'
        : 'This view is unavailable here. Try again or open the official camera page.';
      if (!ok) frame.replaceChildren();
    };
    img.addEventListener('load', () => finish(true), {once: true});
    img.addEventListener('error', () => finish(false), {once: true});
    timeout = setTimeout(() => finish(false), 12000);
    // The publisher sets a long browser cache. Match its one-minute image cadence
    // without polling, loading any unselected view, or relaying frames through our site.
    const src = new URL(camera.dataset.cameraImage);
    src.searchParams.set('x', String(Math.floor(Date.now() / 60000)));
    img.src = src.href;
  }
  function choose(n) {
    index = (n + cameras.length) % cameras.length;
    update();
    if (started) show();
  }
  by('bridge-camera-prev').addEventListener('click', () => choose(index - 1));
  by('bridge-camera-next').addEventListener('click', () => choose(index + 1));
  select.addEventListener('change', () => choose(Number(select.value)));
  load.addEventListener('click', () => { if (!frame.hasAttribute('aria-busy')) show(); });
  update();
  sources.hidden = true;
  carousel.hidden = false;
  // No camera traffic while people use the ship map. Load once on reaching
  // the carousel; older browsers can still use the manual Load button.
  if (typeof IntersectionObserver === 'function') {
    observer = new IntersectionObserver(entries => {
      if (!started && entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.1)) show();
    }, {threshold: 0.1});
    observer.observe(carousel);
  }
})();
