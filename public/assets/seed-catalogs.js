// Seed catalog directory: filter chips and the weekly request-page check.
// The page is complete without this file. The status file lives on the isolated
// seed-catalogs-data branch, written by .github/workflows/seed-catalog-check.yml.
(function () {
  'use strict';
  var STATUS_URL = 'https://raw.githubusercontent.com/izworskic/chrisizworski-com/seed-catalogs-data/seed-catalogs/status.json';
  var STALE_DAYS = 14;
  var list = document.getElementById('catalogs');
  if (!list) return;
  var rows = Array.prototype.slice.call(list.querySelectorAll('.catalog'));
  var count = document.getElementById('count');
  var filters = document.getElementById('filters');

  function showCount(n) {
    if (count) count.textContent = 'Showing ' + n + ' of ' + rows.length + ' seed companies.';
  }

  if (filters) {
    var buttons = Array.prototype.slice.call(filters.querySelectorAll('button[data-filter]'));
    filters.hidden = false;
    filters.addEventListener('click', function (event) {
      var btn = event.target.closest('button[data-filter]');
      if (!btn) return;
      var key = btn.getAttribute('data-filter');
      buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(b === btn)); });
      var shown = 0;
      rows.forEach(function (row) {
        var tags = (row.getAttribute('data-tags') || '').split(' ');
        var match = key === 'all' || tags.indexOf(key) !== -1;
        row.hidden = !match;
        if (match) shown += 1;
      });
      showCount(shown);
    });
    showCount(rows.length);
  }

  function day(iso) {
    var d = new Date(iso);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Detroit' });
  }

  function message(result, when, season, page) {
    switch (result.state) {
      case 'season': return 'Checked ' + when + ': ' + page + ' loads and mentions ' + season + '.';
      case 'reachable': return 'Checked ' + when + ': ' + page + ' loads, but ' + season + ' was not found in its text.';
      case 'blocked': return 'Checked ' + when + ': the site turned away the automated check, so it could not be verified. Try the link yourself.';
      default: return 'Checked ' + when + ': ' + page + ' did not load. Try again later or search the company name.';
    }
  }

  if (!window.fetch) return;
  fetch(STATUS_URL, { cache: 'no-cache' })
    .then(function (res) { if (!res.ok) throw new Error('status ' + res.status); return res.json(); })
    .then(function (report) {
      if (!report || !report.results || !report.checkedAt) return;
      var when = day(report.checkedAt);
      var ageDays = (Date.now() - new Date(report.checkedAt).getTime()) / 86400000;
      var season = report.seasonYear;
      var named = 0;
      rows.forEach(function (row) {
        var result = report.results[row.getAttribute('data-id')];
        var el = row.querySelector('[data-status]');
        if (!result || !el) return;
        if (result.state === 'season') named += 1;
        var page = row.getAttribute('data-page') === 'site' ? 'the company site' : 'the request page';
        el.textContent = message(result, when, season, page);
        el.setAttribute('data-state', result.state);
      });
      var line = document.getElementById('checkline');
      if (line) {
        var reviewed = line.querySelector('time');
        var reviewedText = reviewed ? reviewed.textContent : 'the date above';
        var text ='Last weekly check: ' + when + '. ' + named + ' of ' + rows.length + ' pages mention ' + season + '.';
        if (ageDays > STALE_DAYS) text += ' That check is more than two weeks old, so treat it with care.';
        line.textContent = text + ' Facts about each catalog were read from the company’s own site on ' + reviewedText + '.';
      }
    })
    .catch(function () { /* Keep the static text; it already tells visitors to open each link. */ });
})();
