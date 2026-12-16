/* River cameras: a click-to-play facade for operators' YouTube live streams. Nothing loads from
 * YouTube until the visitor presses play, then a privacy-enhanced (youtube-nocookie) player opens
 * muted. Without JavaScript the static link to the stream still works. */
(function () {
  'use strict';
  function cameraFrame(id, title) {
    var f = document.createElement('iframe');
    f.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&mute=1&playsinline=1&rel=0';
    f.title = title;
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    return f;
  }

  // The town selector and the map both change the board view. A report refresh also
  // emits rsw:view and must leave the current camera running.
  function townPlayer(panel, stage, id, title) {
    const board = panel.closest('#rswBoard[data-js]');
    const stop = panel.closest('[data-rsw-stop]');
    if (!board || !stop) return;
    const town = stop.dataset.rswStop;
    const tab = Array.from(board.querySelectorAll('[data-rsw-view]')).find(t => t.dataset.rswView === town);
    const action = stop.querySelector('.watch-action');
    if (!tab || !action) return;
    const close = panel.querySelector('[data-close-camera]');
    let primary;
    function shut(restoreFocus) {
      stage.replaceChildren();
      panel.hidden = true;
      action.hidden = false;
      if (restoreFocus) primary.focus();
    }
    function play(retry) {
      if (stop.hidden) tab.click();
      if (stop.hidden) return;
      if (retry || !stage.firstChild) stage.replaceChildren(cameraFrame(id, title));
      action.hidden = true;
      panel.hidden = false;
      stage.firstChild.focus({ preventScroll: true });
      panel.scrollIntoView({ block: 'nearest' });
    }
    close.addEventListener('click', () => shut(true));
    panel.querySelector('[data-retry-camera]').addEventListener('click', () => play(true));
    board.addEventListener('rsw:view', () => {
      if (stop.hidden && !panel.hidden) shut(false);
    });
    document.querySelectorAll('a[data-open-camera]').forEach(link => {
      if (link.dataset.openCamera !== town) return;
      const button = document.createElement('button');
      button.type = 'button';
      Object.assign(button.dataset, link.dataset);
      button.textContent = link.textContent;
      button.setAttribute('aria-controls', panel.id);
      button.addEventListener('click', () => play(false));
      if (action.contains(link)) primary = button;
      link.replaceWith(button);
    });
  }

  document.querySelectorAll('[data-river-cam]').forEach(function (box) {
    var id = box.getAttribute('data-yt');
    var title = box.getAttribute('data-title') || 'Live river camera';
    var stage = box.querySelector('[data-river-cam-stage]');
    if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id) || !stage) return;
    if (box.hasAttribute('data-town-player')) return townPlayer(box, stage, id, title);
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'rsw-cam-play';
    btn.innerHTML = '<span class="rsw-cam-glyph" aria-hidden="true">▶</span><span><strong>Play the live camera</strong><small>Opens a muted YouTube player</small></span>';
    btn.setAttribute('aria-label', 'Play live camera: ' + title);
    btn.addEventListener('click', function () {
      var f = cameraFrame(id, title);
      f.loading = 'lazy';
      stage.innerHTML = '';
      stage.appendChild(f);
      box.setAttribute('data-state', 'playing');
      f.focus();
    });
    stage.innerHTML = '';
    stage.appendChild(btn);
    box.setAttribute('data-js', '');
  });
})();
