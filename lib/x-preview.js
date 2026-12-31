'use strict';
// Static cards live outside the original photo and ImageObject records.
// An exact canonical match keeps borrowed article and photo credits intact.
const previews = require('./x-previews.json');
module.exports = function xPreview(canonical) {
  const origin = 'https://chrisizworski.com';
  if (!canonical.startsWith(origin + '/')) return null;
  const key = canonical.slice(origin.length).replace(/\/$/, '');
  if (!Object.hasOwn(previews, key)) return null;
  const [card, alt] = previews[key];
  return { image: origin + '/assets/x-cards/' + card + '-chris-izworski.jpg', alt };
};
