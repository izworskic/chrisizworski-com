'use strict';

const NWS_HEADERS = {
  'User-Agent': '(chrisizworski.com, chris@chrisizworski.com)',
  Accept: 'application/geo+json',
};

function parseWindSpeedMph(str) {
  const nums = String(str || '').match(/\d+/g);
  if (!nums || !nums.length) return 5;
  return Math.max(...nums.map(Number));
}

async function fetchNwsJson(url, timeoutMs = 6500) {
  const res = await fetch(url, {
    headers: NWS_HEADERS,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`NWS HTTP ${res.status}`);
  return res.json();
}

async function fetchPointAndFeed(lat, lon, feedKey = 'forecastHourly') {
  const ptData = await fetchNwsJson(`https://api.weather.gov/points/${lat.toFixed(4)},${lon.toFixed(4)}`);
  const props = ptData?.properties;
  const feedUrl = props?.[feedKey];
  if (!feedUrl) throw new Error(`NO_${feedKey.toUpperCase()}`);
  const fcData = await fetchNwsJson(feedUrl);
  return { point: props, forecast: fcData };
}

function validateUsCoord(query) {
  const latNum = Number(query?.lat);
  const lonNum = Number(query?.lon);
  const lat = Number.isFinite(latNum) && latNum >= 17 && latNum <= 72 ? Math.round(latNum * 100) / 100 : null;
  const lon = Number.isFinite(lonNum) && lonNum >= -180 && lonNum <= -64 ? Math.round(lonNum * 100) / 100 : null;
  return { lat, lon };
}

module.exports = {
  parseWindSpeedMph,
  fetchNwsJson,
  fetchPointAndFeed,
  validateUsCoord,
};
