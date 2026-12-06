'use strict';
// Synthetic NWS and ACIS payloads in the documented response shapes, for tests only.
// Values are generated, not real observations.
const HOUR = 3600000;

function iso(ms) { return new Date(ms).toISOString().replace('.000Z', '+00:00'); }

function series(uom, startMs, hours, fn, step = 1) {
  const values = [];
  for (let i = 0; i < hours; i += step) values.push({validTime: iso(startMs + i * HOUR) + '/PT' + step + 'H', value: fn(i, startMs + i * HOUR)});
  return {uom, values};
}

// A gridpoint forecast starting at `startMs` (hour aligned) for `hours` hours.
function gridPayload({startMs, hours = 96, tempC = 20, windKmh = 10, dirDeg = 270, gustKmh = 20, pop = 10, sky = 20, weather = [], updateMs = startMs} = {}) {
  const val = (v, i, t) => (typeof v === 'function' ? v(i, t) : v);
  const daily = [];
  for (let d = 0; d < Math.ceil(hours / 24); d++) daily.push(d);
  return {properties: {
    updateTime: iso(updateMs),
    temperature: series('wmoUnit:degC', startMs, hours, (i, t) => val(tempC, i, t)),
    apparentTemperature: series('wmoUnit:degC', startMs, hours, (i, t) => val(tempC, i, t) + 1),
    windSpeed: series('wmoUnit:km_h-1', startMs, hours, (i, t) => val(windKmh, i, t)),
    windDirection: series('wmoUnit:degree_(angle)', startMs, hours, (i, t) => val(dirDeg, i, t)),
    windGust: series('wmoUnit:km_h-1', startMs, hours, (i, t) => val(gustKmh, i, t)),
    probabilityOfPrecipitation: series('wmoUnit:percent', startMs, hours, (i, t) => val(pop, i, t)),
    quantitativePrecipitation: series('wmoUnit:mm', startMs, hours, () => 0, 6),
    skyCover: series('wmoUnit:percent', startMs, hours, (i, t) => val(sky, i, t)),
    weather: {values: [{validTime: iso(startMs) + '/PT' + hours + 'H', value: weather}]},
    maxTemperature: {uom: 'wmoUnit:degC', values: []},
    minTemperature: {uom: 'wmoUnit:degC', values: []}
  }};
}

function pointPayload(lat, lon, office = 'APX', x = 50, y = 60) {
  return {properties: {gridId: office, gridX: x, gridY: y,
    forecastGridData: 'https://api.weather.gov/gridpoints/' + office + '/' + x + ',' + y,
    observationStations: 'https://api.weather.gov/gridpoints/' + office + '/' + x + ',' + y + '/stations'}};
}

function stationsPayload(lat, lon, ids = ['KAPN']) {
  return {features: ids.map((id, i) => ({properties: {stationIdentifier: id, name: id + ' test station'}, geometry: {type: 'Point', coordinates: [lon + 0.05 * (i + 1), lat]}}))};
}

// Hourly observations ending at `endMs` going back `hours`, timestamped at :53 like routine METARs.
function observationsPayload({endMs, hours = 74, windKmh = 15, dirDeg = 330, tempC = 5, gustKmh = null}) {
  const val = (v, i, t) => (typeof v === 'function' ? v(i, t) : v);
  const features = [];
  for (let i = hours; i >= 0; i--) {
    const t = Math.floor(endMs / HOUR) * HOUR - i * HOUR - 7 * 60000;
    features.push({properties: {
      timestamp: iso(t),
      windSpeed: {unitCode: 'wmoUnit:km_h-1', value: val(windKmh, i, t), qualityControl: 'V'},
      windDirection: {unitCode: 'wmoUnit:degree_(angle)', value: val(dirDeg, i, t), qualityControl: 'V'},
      windGust: {unitCode: 'wmoUnit:km_h-1', value: gustKmh === null ? null : val(gustKmh, i, t), qualityControl: 'Z'},
      temperature: {unitCode: 'wmoUnit:degC', value: val(tempC, i, t), qualityControl: 'V'},
      precipitationLastHour: {unitCode: 'wmoUnit:mm', value: null, qualityControl: 'Z'}
    }});
  }
  return {features: features.reverse()};
}

function json(body, status = 200) {
  return {ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body)};
}

module.exports = {HOUR, iso, series, gridPayload, pointPayload, stationsPayload, observationsPayload, json};
