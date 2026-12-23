// The ordinary file links remain usable when this enhancement is unavailable.
(() => {
  const viewer = document.getElementById('viewer');
  if (!viewer || typeof viewer.showModal !== 'function') return;
  const links = Array.from(document.querySelectorAll('#farm-album a.original'));
  let index = 0;
  function show(position) {
    index = (position + links.length) % links.length;
    const link = links[index];
    const picture = link.querySelector('img').cloneNode();
    picture.loading = 'eager';
    viewer.querySelector('.enlargement').replaceChildren(picture);
    viewer.querySelector('#album-title').textContent = (index + 1) + ' / ' + links.length;
    const caption = link.nextElementSibling;
    const credit = caption.querySelector('.art-credit')?.textContent || 'Chris Izworski';
    viewer.querySelector('p').textContent = caption.firstChild.textContent.trim() + ' — ' + credit;
    viewer.querySelector('.file').href = link.href;
  }
  links.forEach((link, position) => {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button) return;
      show(position);
      viewer.showModal();
      event.preventDefault();
    });
  });
  viewer.querySelector('[data-close]').addEventListener('click', () => viewer.close());
  viewer.querySelectorAll('[data-move]').forEach(button => {
    button.addEventListener('click', () => show(index + Number(button.dataset.move)));
  });
  viewer.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      show(index + (event.key === 'ArrowLeft' ? -1 : 1));
    }
  });
  viewer.addEventListener('close', () => viewer.querySelector('.enlargement').replaceChildren());
})();
