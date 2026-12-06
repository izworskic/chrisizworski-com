(function () {
  'use strict';
  // City of Sturgeon Bay tower cameras, one at a time in YouTube's privacy-enhanced player,
  // the same streams the Door County Maritime Museum embeds. Nothing loads from YouTube until the
  // viewer is scrolled into view or a camera is chosen; no polling or rehosting.
  const by = id => document.getElementById(id);
  const viewer = by('cam-viewer'), sources = by('cam-sources');
  if (!viewer || !sources) return;
  const tabs = by('cam-tabs'), frame = by('cam-frame'), load = by('cam-load'), label = by('cam-name'), source = by('cam-source');
  const cameras = [...sources.querySelectorAll('a[data-camera-video]')].filter(a => /^[A-Za-z0-9_-]{11}$/.test(a.dataset.cameraVideo));
  if (!cameras.length || !tabs || !frame || !load || !label || !source) return;
  let index = 0, started = false, observer;
  const name = camera => camera.dataset.cameraName || camera.textContent.trim();
  const buttons = cameras.map((camera, n) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = name(camera);
    b.addEventListener('click', () => { index = n; update(); show(); });
    tabs.append(b);
    return b;
  });
  function update() {
    const camera = cameras[index];
    buttons.forEach((b, n) => b.setAttribute('aria-pressed', String(n === index)));
    label.textContent = name(camera);
    source.href = camera.href;
    source.textContent = 'Open ' + name(camera) + ' on YouTube ↗';
  }
  function show() {
    started = true;
    observer?.disconnect();
    const camera = cameras[index];
    const player = document.createElement('iframe');
    player.title = 'City of Sturgeon Bay camera: ' + name(camera);
    player.src = 'https://www.youtube-nocookie.com/embed/' + camera.dataset.cameraVideo + '?autoplay=1&mute=1&playsinline=1&rel=0';
    player.referrerPolicy = 'strict-origin-when-cross-origin';
    player.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    player.allowFullscreen = true;
    player.loading = 'lazy';
    // The frame keeps its 16:9 space before and after loading, so nothing below it moves.
    frame.replaceChildren(player);
  }
  load.addEventListener('click', show);
  update();
  sources.hidden = true;
  viewer.hidden = false;
  if (typeof IntersectionObserver === 'function') {
    observer = new IntersectionObserver(entries => {
      if (!started && entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.35)) show();
    }, {threshold: 0.35});
    observer.observe(frame);
  }
})();
