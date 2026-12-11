'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const baseUrl = process.env.XC_TEST_URL || 'http://127.0.0.1:4173/michigan-cross-country-skiing/';
const outDir = path.join(process.cwd(), 'artifacts', 'xc-weekend-browser');
fs.mkdirSync(outDir, { recursive: true });

const report = {
  commit: process.env.XC_EXPECTED_HEAD || process.env.GITHUB_SHA || 'local',
  url: baseUrl,
  generatedAt: new Date().toISOString(),
  viewports: [],
  interactions: {},
  noJavaScript: {},
  runtimeErrors: [],
  accessibility: []
};


function luminance(hex) {
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const linear = rgb.map(v => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}
function contrastRatio(foreground, background) {
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

function localDateTime(hoursAgo) {
  const date = new Date(Date.now() - hoursAgo * 3600000);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

async function main() {
  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.CHROME_PATH || undefined,
      args: ['--no-sandbox', '--disable-dev-shm-usage']
    });

    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(baseUrl).origin });
    const page = await context.newPage();
    page.on('pageerror', error => report.runtimeErrors.push(String(error)));
    const response = await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    assert.ok(response && response.ok(), 'XC page must load from the local built site');
    await page.waitForFunction(() => {
      const element = document.querySelector('#xc-choices');
      return element && !element.hidden;
    }, null, { timeout: 10000 });
    assert.equal(await page.locator('#xc-weekend-planner').getAttribute('role'), 'region');
    assert.equal(await page.locator('#xc-verdict-announcement').getAttribute('role'), 'status');
    assert.equal(await page.locator('#xc-verdict-announcement').getAttribute('aria-live'), 'polite');
    const shareBeforeResults = await page.evaluate(() => { const share=document.querySelector('.xc-match-tools'),results=document.querySelector('#xc-match-list'); return Boolean(share&&results&&(share.compareDocumentPosition(results)&Node.DOCUMENT_POSITION_FOLLOWING)); });
    assert.equal(shareBeforeResults, true, 'Shortlist sharing must be discoverable before the result list');
    const primaryTouchHeights = await page.evaluate(() => ['#xc-region', '#xc-fit', '#xc-share-shortlist'].map(selector => ({ selector, height: Math.round(document.querySelector(selector).getBoundingClientRect().height) })));
    assert.ok(primaryTouchHeights.every(item => item.height >= 44), 'Primary filters and shortlist action must meet the 44px touch target baseline');
    report.interactions.primaryTouchTargets = 'PASS';


    const gradientContrast = [
      { label: 'Hero eyebrow on darkest hero gradient stop', foreground: '#2b5d55', background: '#cbdedb' },
      { label: 'Trail region label on darkest trail-head gradient stop', foreground: '#ffffff', background: '#23685d' },
      { label: 'Winter card kicker on darkest ice-card gradient stop', foreground: '#ffffff', background: '#315c69' },
      { label: 'Body text on darkest body gradient stop', foreground: '#102322', background: '#edf6f5' },
      { label: 'Navigation text on darkest body gradient stop', foreground: '#35524f', background: '#edf6f5' },
      { label: 'Hero lead text on darkest hero gradient stop', foreground: '#2e4b48', background: '#cbdedb' },
      { label: 'Decision number on white', foreground: '#4e655f', background: '#ffffff' },
      { label: 'Camera status on pale camera frame', foreground: '#4e655f', background: '#dce8e6' }
    ].map(item => ({ ...item, ratio: Number(contrastRatio(item.foreground, item.background).toFixed(2)) }));
    assert.ok(gradientContrast.every(item => item.ratio >= 4.5), 'All manually evaluated gradient and solid color pairs must meet WCAG AA');
    const renderedContrastColors = await page.evaluate(() => ({
      eyebrow: getComputedStyle(document.querySelector('.hero .eyebrow')).color,
      trailPlace: getComputedStyle(document.querySelector('.trail-head .place')).color,
      trailPlaceOpacity: getComputedStyle(document.querySelector('.trail-head .place')).opacity,
      winterKicker: getComputedStyle(document.querySelector('.winter-card .kicker')).color
    }));
    assert.equal(renderedContrastColors.eyebrow, 'rgb(43, 93, 85)');
    assert.equal(renderedContrastColors.trailPlace, 'rgb(255, 255, 255)');
    assert.equal(renderedContrastColors.trailPlaceOpacity, '1');
    assert.equal(renderedContrastColors.winterKicker, 'rgb(255, 255, 255)');
    report.gradientContrast = { result: 'PASS', pairs: gradientContrast, renderedColors: renderedContrastColors };

    await page.addScriptTag({ content: require('axe-core').source });

    for (const width of [360, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 });
      await page.waitForTimeout(120);
      const metrics = await page.evaluate(() => {
        const root = document.documentElement;
        const desk = document.querySelector('#xc-weekend-planner');
        const matches = document.querySelector('#xc-match-list');
        const hero = document.querySelector('.hero');
        return {
          viewportWidth: innerWidth,
          documentWidth: root.scrollWidth,
          horizontalOverflow: root.scrollWidth > innerWidth,
          weekendDeskWidth: Math.round(desk.getBoundingClientRect().width),
          heroWidth: Math.round(hero.getBoundingClientRect().width),
          matchColumns: getComputedStyle(matches).gridTemplateColumns.split(' ').length,
          verdict: document.querySelector('#xc-verdict').dataset.state,
          choicesVisible: !document.querySelector('#xc-choices').hidden,
          matchCount: document.querySelectorAll('#xc-match-list article').length
        };
      });
      assert.equal(metrics.horizontalOverflow, false, 'No horizontal overflow at ' + width + 'px');
      assert.equal(metrics.verdict, 'caution', 'Default evidence state must fail closed at ' + width + 'px');
      assert.equal(metrics.choicesVisible, true, 'Filters must be available at ' + width + 'px');
      assert.equal(metrics.matchCount, 8, 'All eight trail systems must be visible before a preference is chosen at ' + width + 'px');
      assert.equal(await page.locator('#xc-fit').inputValue(), 'all', 'Default capability must be neutral at ' + width + 'px');
      assert.equal(metrics.matchColumns, width <= 560 ? 1 : 2, 'Trail cards must reflow at ' + width + 'px');

      const actionPositions = await page.evaluate(() => {
        const top = document.querySelector('#xc-weekend-planner').getBoundingClientRect().top;
        const loc = selector => { const b = document.querySelector(selector).getBoundingClientRect(); return { top: Math.round(b.top-top), bottom: Math.round(b.bottom-top), height: Math.round(b.height) }; };
        return { observed: loc('[data-placement="xc-weekend-observed"]'), forecast: loc('[data-placement="xc-weekend-forecast"]'), trip: loc('#xc-trip-check summary'), results: loc('#xc-match-list') };
      });
      for (const key of ['observed','forecast','trip']) {
        assert.ok(actionPositions[key].bottom <= actionPositions.results.top, key + ' must precede all result cards at ' + width);
        assert.ok(actionPositions[key].height >= 44, key + ' must meet touch baseline at ' + width);
      }
      assert.ok(actionPositions.trip.bottom <= 650, 'Trip check must be reachable within 650px of the planner start at ' + width + ': ' + JSON.stringify(actionPositions));
      metrics.actionPositions = actionPositions;

      const axe = await page.evaluate(async () => {
        const result = await window.axe.run(document, {
          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }
        });
        return {
          violations: result.violations.map(v => ({
            id: v.id,
            impact: v.impact,
            help: v.help,
            nodes: v.nodes.map(n => ({ target: n.target, failureSummary: n.failureSummary }))
          })),
          passes: result.passes.length,
          incomplete: result.incomplete.map(v => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.map(n => ({ target: n.target, failureSummary: n.failureSummary })) }))
        };
      });
      report.accessibility.push({ width, ...axe });
      report.viewports.push(metrics);
      await page.screenshot({
        path: path.join(outDir, 'xc-weekend-' + width + '-viewport.png'),
        fullPage: false,
        animations: 'disabled'
      });
      await page.locator('#xc-weekend-planner').evaluate(el => el.scrollIntoView({block:'start',behavior:'instant'}));
      await page.screenshot({path:path.join(outDir, 'xc-weekend-' + width + '-planner.png'), animations:'disabled'});
      await page.evaluate(() => window.scrollTo({top:0,behavior:'instant'}));
      await page.screenshot({
        path: path.join(outDir, 'xc-weekend-' + width + '.png'),
        fullPage: true,
        animations: 'disabled'
      });
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('#xc-region').focus();
    await page.keyboard.press('Tab');
    const nextFocus = await page.evaluate(() => document.activeElement.id);
    assert.equal(nextFocus, 'xc-fit', 'Tab order must move from region to ski requirement');
    await page.keyboard.press('Shift+Tab');
    const focus = await page.locator('#xc-region').evaluate(el => ({
      active: document.activeElement === el,
      outlineStyle: getComputedStyle(el).outlineStyle,
      outlineWidth: parseFloat(getComputedStyle(el).outlineWidth)
    }));
    assert.equal(focus.active, true, 'Region filter must be keyboard focusable');
    assert.ok(focus.outlineStyle !== 'none' && focus.outlineWidth >= 2, 'Keyboard focus must be visibly outlined');

    await page.locator('#xc-region').selectOption('north');
    await page.locator('#xc-fit').selectOption('classic');
    assert.equal(new URL(page.url()).searchParams.get('region'), 'north');
    assert.equal(new URL(page.url()).searchParams.get('fit'), 'classic');
    assert.equal(await page.locator('#xc-match-list article').count(), 2);
    await page.locator('#xc-share-shortlist').click();
    assert.match(await page.locator('#xc-share-status').innerText(), /copied/i);
    const copiedShortlist = await page.evaluate(() => navigator.clipboard.readText());
    assert.equal(copiedShortlist, new URL(baseUrl).origin + new URL(baseUrl).pathname + '?region=north&fit=classic');
    await page.goBack();
    await page.waitForFunction(() => document.querySelector('#xc-region').value === 'north' && document.querySelector('#xc-fit').value === 'all');
    assert.equal(await page.locator('#xc-match-list article').count(), 5);
    await page.goForward();
    await page.waitForFunction(() => document.querySelector('#xc-region').value === 'north' && document.querySelector('#xc-fit').value === 'classic');
    assert.equal(await page.locator('#xc-match-list article').count(), 2);
    report.interactions.shareableShortlist = 'PASS';
    report.interactions.browserHistoryRestoration = 'PASS';
    await page.locator('#xc-region').selectOption('all');
    await page.locator('#xc-fit').selectOption('all');

    await page.locator('#xc-region').selectOption('up');
    await page.locator('#xc-fit').selectOption('snowmaking');
    const emptyCount = await page.locator('#xc-match-list article').count();
    const emptyMessage = await page.locator('#xc-match-note').innerText();
    assert.equal(emptyCount, 0);
    assert.match(emptyMessage, /No documented match/i);
    assert.equal(await page.locator('#xc-verdict').getAttribute('data-state'), 'caution');

    await page.locator('#xc-region').selectOption('all');
    await page.locator('#xc-fit').selectOption('all');
    assert.equal(await page.locator('#xc-match-list article').count(), 8);
    await page.locator('#xc-fit').selectOption('snowmaking');
    await page.locator('#xc-trip-check summary').click();
    const expandedAxe = await page.evaluate(async () => {
      const result = await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }
      });
      return {
        violations: result.violations.map(v => ({
          id: v.id, impact: v.impact, help: v.help,
          nodes: v.nodes.map(n => ({ target: n.target, failureSummary: n.failureSummary }))
        })),
        passes: result.passes.length,
        incomplete: result.incomplete.map(v => ({ id: v.id, impact: v.impact, help: v.help }))
      };
    });
    report.accessibility.push({ width: 390, state: 'trip-check-expanded', ...expandedAxe });
    await page.screenshot({ path: path.join(outDir, 'xc-weekend-390-trip-check-expanded.png'), fullPage: false, animations: 'disabled' });
    await page.locator('#xc-trail').selectOption('forbush');
    assert.match(await page.locator('#xc-match-list article').filter({ hasText: 'Forbush Corner Nordic' }).locator('a').innerText(), /operator grooming report/i);
    await page.locator('#xc-report').selectOption('open');
    await page.locator('#xc-report-time').fill(localDateTime(1));
    await page.locator('#xc-operator-current').check();
    await page.locator('#xc-forecast-check').check();
    assert.equal(await page.locator('#xc-verdict').getAttribute('data-state'), 'go');
    const goText = await page.locator('#xc-verdict-detail').innerText();
    assert.match(goText, /not a safety or opening guarantee/i);
    const goAccessibleStatus = await page.locator('#xc-verdict-announcement').innerText();
    assert.match(goAccessibleStatus, /GO .*not a safety or opening guarantee/i);
    await page.locator('#xc-trail').selectOption('huron');
    assert.equal(await page.locator('#xc-verdict').getAttribute('data-state'), 'caution');
    assert.equal(await page.locator('#xc-report').inputValue(), 'unknown');
    assert.equal(await page.locator('#xc-report-time').inputValue(), '');
    assert.equal(await page.locator('#xc-operator-current').isChecked(), false);
    assert.equal(await page.locator('#xc-forecast-check').isChecked(), false);
    await page.locator('#xc-trail').selectOption('forbush');
    await page.locator('#xc-report').selectOption('open');
    await page.locator('#xc-report-time').fill(localDateTime(1));
    await page.locator('#xc-operator-current').check();
    await page.locator('#xc-forecast-check').check();
    assert.equal(await page.locator('#xc-verdict').getAttribute('data-state'), 'go');

    await page.locator('#xc-report').selectOption('closed');
    assert.equal(await page.locator('#xc-verdict').getAttribute('data-state'), 'no-go');
    assert.match(await page.locator('#xc-verdict-announcement').innerText(), /^NO-GO/);

    await page.locator('#xc-report').selectOption('open');
    await page.locator('#xc-report-time').fill(localDateTime(37));
    await page.locator('#xc-operator-current').uncheck();
    assert.equal(await page.locator('#xc-verdict').getAttribute('data-state'), 'caution');
    assert.match(await page.locator('#xc-verdict-announcement').innerText(), /^CAUTION/);
    assert.match(await page.locator('#xc-report-age').innerText(), /37\.0 hours/i);
    await page.locator('#xc-operator-current').check();
    assert.equal(await page.locator('#xc-verdict').getAttribute('data-state'), 'go');

    await page.locator('#xc-reset').click();
    assert.equal(await page.locator('#xc-verdict').getAttribute('data-state'), 'caution');
    assert.match(await page.locator('#xc-report-age').innerText(), /unverified/i);

    report.interactions = {
      keyboardTabOrder: 'PASS',
      visibleKeyboardFocus: 'PASS',
      accessibleVerdictAnnouncement: 'PASS',
      changingTrailClearsPriorEvidence: 'PASS',
      operatorSpecificLinkLabel: 'PASS',
      noMatchingTrail: { count: emptyCount, message: emptyMessage, verdict: 'CAUTION' },
      allEightTrails: 'PASS',
      recentUserConfirmedReport: 'GO',
      operatorClosure: 'NO-GO',
      olderReportWithoutCurrentOperatorAttestation: 'CAUTION',
      olderReportWithExplicitCurrentAttestation: 'GO',
      resetToUnknown: 'CAUTION',
      shareableShortlist: 'PASS',
      browserHistoryRestoration: 'PASS',
      shareActionBeforeResults: 'PASS',
      evidenceAndTripCheckBeforeResultsAtAllWidths: 'PASS',
      primaryTouchTargets: 'PASS'
    };

    const noJsContext = await browser.newContext({
      javaScriptEnabled: false,
      viewport: { width: 360, height: 844 },
      deviceScaleFactor: 1
    });
    const noJsPage = await noJsContext.newPage();
    const noJsResponse = await noJsPage.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    assert.ok(noJsResponse && noJsResponse.ok());
    const noJs = await noJsPage.evaluate(() => ({
      choicesRemainHidden: document.querySelector('#xc-choices').hidden,
      staticTrailCards: document.querySelectorAll('#xc-match-list article').length,
      fullTrailGuideCards: document.querySelectorAll('#trail-picks .trail').length,
      fallback: document.querySelector('noscript').innerText,
      observedLink: !!document.querySelector('a[href="/michigan-snow-totals/"]'),
      forecastLink: !!document.querySelector('a[href="https://xcski.chrisizworski.com/"]')
    }));
    assert.equal(noJs.choicesRemainHidden, true);
    assert.equal(noJs.staticTrailCards, 2);
    assert.equal(noJs.fullTrailGuideCards, 8);
    assert.match(noJs.fallback, /JavaScript is off/i);
    assert.match(noJs.fallback, /all eight trail systems/i);
    assert.equal(noJs.observedLink, true);
    assert.equal(noJs.forecastLink, true);
    report.noJavaScript = { width: 360, ...noJs, result: 'PASS' };
    await noJsPage.screenshot({ path: path.join(outDir, 'xc-weekend-no-javascript-360.png'), fullPage: true });
    await noJsContext.close();

    const serious = report.accessibility.flatMap(v => v.violations
      .filter(x => x.impact === 'critical' || x.impact === 'serious')
      .map(x => ({ width: v.width, id: x.id, impact: x.impact, help: x.help, nodes: x.nodes })));
    const nonContrastIncomplete = report.accessibility.flatMap(v => v.incomplete
      .filter(x => x.id !== 'color-contrast')
      .map(x => ({ width: v.width, id: x.id, impact: x.impact, help: x.help })));
    report.accessibilitySummary = {
      scans: report.accessibility.length,
      totalViolations: report.accessibility.reduce((sum, v) => sum + v.violations.length, 0),
      seriousOrCritical: serious,
      nonContrastIncomplete
    };
    assert.deepEqual(serious, [], 'No serious or critical WCAG 2.1 A/AA violations at any viewport');
    assert.deepEqual(nonContrastIncomplete, [], 'No non-contrast axe incomplete findings remain at any viewport');
    assert.deepEqual(report.runtimeErrors, [], 'No uncaught JavaScript runtime errors');
    report.result = 'PASS';
  } catch (error) {
    report.result = 'FAIL';
    report.error = String(error && error.stack || error);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  }
}

main();
