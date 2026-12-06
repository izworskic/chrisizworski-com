(function () {
  'use strict';
  // City of Sturgeon Bay tower cameras, shown one at a time with YouTube's
  // privacy-enhanced player, the same streams the Door County Maritime Museum embeds.
  // No camera traffic until the carousel is reached; no polling or rehosting.
  const by = id => document.getElementById(id);
  const carousel = by('cam-carousel');
  const sources = by('cam-sources');
  if (!carousel || !sources) return;
  const select = by('cam-select'), frame = by('cam-frame'), status = by('cam-status');
  const position = by('cam-position'), source = by('cam-source'), load = by('cam-load');
  const prev = by('cam-prev'), next = by('cam-next');
  const cameras = [...sources.querySelectorAll('a[data-camera-video]')]
    .filter(a => /^[A-Za-z0-9_-]{11}$/.test(a.dataset.cameraVideo));
  if (!cameras.length || !select || !frame || !status || !position || !source || !load || !prev || !next) return;
  let index = 0, started = false, observer;
  const name = camera => camera.dataset.cameraName || camera.textContent.trim();
  cameras.forEach((camera, n) => select.add(new Option(name(camera), String(n))));
  function update() {
    const camera = cameras[index];
    select.value = String(index);
    position.textContent = 'Camera ' + (index + 1) + ' of ' + cameras.length;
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
    player.loading = 'eager';
    frame.replaceChildren(player);
    frame.hidden = false;
    load.textContent = 'Reload camera';
    status.textContent = name(camera) + ', streamed live by the City of Sturgeon Bay. If YouTube says the stream is offline, try the other view.';
  }
  function choose(n) {
    index = (n + cameras.length) % cameras.length;
    update();
    if (started) show();
  }
  prev.addEventListener('click', () => choose(index - 1));
  next.addEventListener('click', () => choose(index + 1));
  select.addEventListener('change', () => choose(Number(select.value)));
  load.addEventListener('click', show);
  update();
  sources.hidden = true;
  carousel.hidden = false;
  if (typeof IntersectionObserver === 'function') {
    observer = new IntersectionObserver(entries => {
      if (!started && entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.1)) show();
    }, {threshold: 0.1});
    observer.observe(carousel);
  }
})();
