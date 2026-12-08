// Loads generated reports in Chromium. Set CHROME_PATH to use an installed
// Chrome; otherwise Playwright's own Chromium is used
// (`npx playwright install chromium`). Set WHAT_IF_SCREENSHOTS to a directory
// to also capture every laboratory at three sizes in both themes.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { maliciousRecord, recorded, recordedIds, skillRoot } from '../helpers.mjs';

const require = createRequire(import.meta.url);
let axeSource;
try { axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'); } catch { /* skip below */ }

let chromium;
try { ({ chromium } = await import('playwright')); } catch { /* reported as a skip below */ }
const skip = !chromium && 'playwright is not installed (npm install)';
const { renderReport } = await import(join(skillRoot, 'scripts', 'report.mjs'));
const { galleryIndex } = await import(join(skillRoot, 'scripts', 'gallery.mjs'));

const dir = mkdtempSync(join(os.tmpdir(), 'what-if-browser-'));
let browser;
const files = {};

before(async () => {
  if (skip) return;
  const records = recordedIds.map(recorded);
  files.all = join(dir, 'all.html');
  writeFileSync(files.all, await renderReport(records));
  files.hostile = join(dir, 'hostile.html');
  writeFileSync(files.hostile, await renderReport([await maliciousRecord('state-ownership'), await maliciousRecord('async-race')]));
  files.gallery = join(dir, 'index.html');
  writeFileSync(files.gallery, galleryIndex([await maliciousRecord('keys-identity'), ...records]));
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
});

after(async () => {
  await browser?.close();
  rmSync(dir, { recursive: true, force: true });
});

async function open(file, { hash = '', ...options } = {}) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, ...options });
  const errors = [];
  const dialogs = [];
  page.on('pageerror', error => errors.push(String(error)));
  page.on('console', message => message.type() === 'error' && errors.push(message.text()));
  page.on('dialog', dialog => { dialogs.push(dialog.message()); dialog.dismiss(); });
  page.on('request', request => {
    if (!/^(file|data|blob):/.test(request.url())) errors.push(`network request to ${request.url()}`);
  });
  await page.goto(`file://${file}${hash}`);
  await page.locator('main section').first().waitFor();
  return { page, errors, dialogs };
}

const expectedSections = {
  'state-ownership': ['hypothesis', 'replay', 'contracts', 'measures', 'graph', 'tradeoffs', 'source', 'evidence'],
  'async-race': ['hypothesis', 'replay', 'counterexample', 'contracts', 'measures', 'graph', 'tradeoffs', 'source', 'evidence'],
  'break-even': ['hypothesis', 'replay', 'break-even', 'contracts', 'graph', 'tradeoffs', 'source', 'evidence'],
  'architecture-comparison': ['hypothesis', 'replay', 'contracts', 'measures', 'graph', 'tradeoffs', 'source', 'evidence'],
  'rebuild-rendering': ['hypothesis', 'replay', 'contracts', 'measures', 'graph', 'tradeoffs', 'source', 'evidence'],
  'typed-property-search': ['hypothesis', 'replay', 'property-search', 'contracts', 'measures', 'graph', 'tradeoffs', 'source', 'evidence'],
};

test('every laboratory renders without errors or network access', { skip }, async () => {
  const { page, errors } = await open(files.all);
  for (const id of recordedIds) {
    await page.locator('.lab-tab', { hasText: recorded(id).experiment.title.replace(/ What-If$/, '') }).click();
    await page.locator('main h1').waitFor();
    const sections = await page.$$eval('main section[id]', nodes => nodes.map(node => node.id));
    if (expectedSections[id]) assert.deepEqual(sections, expectedSections[id], id);
    assert.ok(sections.includes('evidence'), id);
    assert.equal(new URL(page.url()).hash.split('/')[0], `#lab-${id}`);
  }
  assert.deepEqual(errors, []);
  await page.close();
});

test('hostile evidence is displayed as text and never executes', { skip }, async () => {
  const { page, errors, dialogs } = await open(files.hostile, { hash: '#lab-async-race' });
  const pwned = () => page.evaluate(() => window.__whatIfPwned ?? null);
  assert.equal(await pwned(), null);
  await page.getByRole('button', { name: /next/i }).first().click();
  await page.getByRole('button', { name: /next/i }).first().click();
  for (const tab of await page.locator('.source-tab').all()) await tab.click();
  for (const button of await page.locator('#contracts td button').all()) await button.click();
  for (const edge of await page.locator('#graph .gedge').all()) { await edge.focus(); await page.keyboard.press('Enter'); }
  await page.getByRole('button', { name: 'Internals' }).click();
  await page.locator('.lab-tab').first().click();
  await page.getByRole('button', { name: /next/i }).first().click();
  assert.equal(await pwned(), null);
  assert.deepEqual(dialogs, []);
  assert.equal(await page.locator('main img, main iframe, main script').count(), 0);
  assert.equal(await page.locator('[onerror], [onload], [onclick]').count(), 0);
  assert.ok(await page.getByText('window.__whatIfPwned', { exact: false }).first().isVisible(), 'payloads are shown as text');
  const hrefs = await page.$$eval('a[href]', anchors => anchors.map(anchor => anchor.getAttribute('href')));
  assert.ok(hrefs.every(href => href.startsWith('#') || href.startsWith('https://')), hrefs.join(' '));
  assert.deepEqual(errors, []);
  await page.close();
});

test('the gallery is static and escapes hostile records', { skip }, async () => {
  const { page, errors, dialogs } = await open(files.gallery);
  assert.equal(await page.evaluate(() => window.__whatIfPwned ?? null), null);
  assert.equal(await page.locator('script').count(), 0);
  assert.equal(await page.locator('.card').count(), recordedIds.length + 1);
  assert.deepEqual(dialogs, []);
  assert.deepEqual(errors.filter(error => !error.includes('network request')), []);
  await page.close();
});

test('keyboard users can reach and operate every control', { skip }, async () => {
  const { page, errors } = await open(files.all, { hash: '#lab-state-ownership' });
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Skip to the experiment');
  const unnamed = await page.$$eval('button, [role=button], input, select, a[href]', nodes => nodes
    .filter(node => !(node.getAttribute('aria-label') || node.textContent.trim() || node.getAttribute('aria-labelledby') || node.closest('label') || node.id && document.querySelector(`label[for="${node.id}"]`)))
    .map(node => node.outerHTML.slice(0, 120)));
  assert.deepEqual(unnamed, []);
  const ids = await page.$$eval('[id]', nodes => nodes.map(node => node.id));
  assert.equal(new Set(ids).size, ids.length, 'element ids are unique');
  const slider = page.locator('#replay input[type=range]');
  const start = Number(await slider.inputValue());
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(Number(await slider.inputValue()), start + 1);
  const depth = page.getByRole('button', { name: 'Beginner' });
  await depth.focus();
  await page.keyboard.press('Enter');
  assert.equal(await depth.getAttribute('aria-pressed'), 'true');
  await page.locator('#graph .gedge').first().focus();
  await page.keyboard.press('Enter');
  assert.ok((await page.locator('.inspector-detail h3').textContent()).length > 0);
  assert.deepEqual(errors, []);
  await page.close();
});

test('themes switch and reduced motion disables smooth scrolling', { skip }, async () => {
  const { page } = await open(files.all, { colorScheme: 'dark', reducedMotion: 'reduce' });
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior), 'auto');
  await page.locator('.topbar button[aria-label*="theme" i]').first().click();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light');
  await page.close();
});

test('presentation mode hides the rail and secondary sections', { skip }, async () => {
  const { page, errors } = await open(files.all, { hash: '#lab-state-ownership' });
  await page.getByRole('button', { name: 'Enter presentation mode' }).click();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.present), 'true');
  assert.equal(await page.locator('.rail').evaluate(el => getComputedStyle(el).display), 'none');
  await page.keyboard.press('p');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.present), 'false');
  assert.deepEqual(errors, []);
  await page.close();
});

test('the evidence section offers an architecture decision report', { skip }, async () => {
  const { page, errors } = await open(files.all, { hash: '#lab-break-even' });
  await page.getByRole('button', { name: 'Download architecture decision report' }).waitFor();
  assert.match(await page.locator('#evidence h3').last().innerText(), /Original implementation preferable/);
  assert.deepEqual(errors, []);
  await page.close();
});

test('body text meets a 4.5:1 contrast ratio in both themes', { skip }, async () => {
  const luminance = hex => {
    const rgb = [1, 3, 5].map(i => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  };
  const contrast = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  for (const theme of ['light', 'dark']) {
    const { page } = await open(files.all, { colorScheme: theme });
    await page.locator('.topbar button[aria-label*="theme" i]').first().evaluate((button, want) => {
      const dark = document.documentElement.dataset.theme === 'dark';
      if ((want === 'dark') !== dark) button.click();
    }, theme);
    const colors = await page.evaluate(() => {
      const css = getComputedStyle(document.documentElement);
      const hex = value => {
        const probe = document.createElement('span');
        probe.style.color = value;
        document.body.append(probe);
        const rgb = getComputedStyle(probe).color.match(/\d+/g).map(Number);
        probe.remove();
        return `#${rgb.map(n => n.toString(16).padStart(2, '0')).join('')}`;
      };
      return { ink: hex(css.getPropertyValue('--ink')), paper: hex(css.getPropertyValue('--paper')), muted: hex(css.getPropertyValue('--muted')) };
    });
    assert.ok(contrast(colors.ink, colors.paper) >= 7, `${theme} ink/paper ${contrast(colors.ink, colors.paper)}`);
    assert.ok(contrast(colors.muted, colors.paper) >= 4.5, `${theme} muted/paper ${contrast(colors.muted, colors.paper)}`);
    await page.close();
  }
});

test('the typed property lab shows the generated failing input', { skip: skip || (!recordedIds.includes('typed-property-search') && 'typed-property-search not recorded') }, async () => {
  const { page, errors } = await open(files.all, { hash: '#lab-typed-property-search' });
  await page.locator('#property-search').waitFor();
  assert.match(await page.locator('#property-search h2').innerText(), /generated input|counterexample/i);
  assert.match(await page.locator('#property-search').innerText(), /1 × 1p at 1% off/);
  assert.deepEqual(errors, []);
  await page.close();
});

test('rebuild-rendering replay labels debug paints separately from builds', { skip }, async () => {
  const { page, errors } = await open(files.all, { hash: '#lab-rebuild-rendering' });
  await page.getByRole('button', { name: /next/i }).first().click();
  assert.match(await page.locator('.events h4').first().innerText(), /debug paint/i);
  assert.ok(await page.getByText('debug paint (not a frame time)').count() > 0);
  assert.deepEqual(errors, []);
  await page.close();
});

test('replay shows the recorded element tree for the architecture lab', { skip }, async () => {
  const { page, errors } = await open(files.all, { hash: '#lab-architecture-comparison' });
  await page.locator('.tree .tnode').first().waitFor();
  assert.ok(await page.locator('.tree .tnode').count() > 0);
  assert.deepEqual(errors, []);
  await page.close();
});

test('changing sizes rewrites the re-run command without changing the recorded chart', { skip }, async () => {
  const { page, errors } = await open(files.all, { hash: '#lab-break-even' });
  await page.locator('#break-even-rerun-command').waitFor();
  const before = await page.locator('#break-even-rerun-command').innerText();
  const operating = await page.locator('.operating').innerText();
  const chart = await page.locator('#break-even figure.chart').innerHTML();
  const ids = await page.$$eval('[id]', nodes => nodes.map(node => node.id));
  assert.equal(new Set(ids).size, ids.length, 'element ids are unique');
  const sizes = page.locator('#break-even-rerun-command-sizes');
  await sizes.fill('4, 512');
  await sizes.dispatchEvent('change');
  const command = await page.locator('#break-even-rerun-command').innerText();
  assert.match(command, /node scripts\/run\.mjs --lab break-even --sizes 4,512/);
  assert.notEqual(command, before);
  assert.match(await page.locator('#break-even .rerun-card').innerText(), /512 was not measured/);
  assert.equal(await page.locator('.operating').innerText(), operating);
  assert.equal(await page.locator('#break-even figure.chart').innerHTML(), chart);
  assert.deepEqual(errors, []);
  await page.close();
});

test('Chromium accessibility tree exposes landmarks, the skip link and the question', { skip }, async () => {
  // Chromium's accessibility tree, not VoiceOver, NVDA or TalkBack.
  const { page, errors } = await open(files.all, { hash: '#lab-break-even' });
  const snapshot = await page.locator('body').ariaSnapshot();
  assert.match(snapshot, /Skip to the experiment/);
  assert.match(snapshot, /- banner:/);
  assert.match(snapshot, /- navigation "Sections":/);
  assert.match(snapshot, /- main:/);
  assert.match(snapshot, /heading "Would indexing the product catalogue by id in a Map make price lookups faster\?"/);
  assert.match(snapshot, /heading "Original implementation preferable under tested conditions"/);
  const roles = await page.evaluate(() => ({
    banner: Boolean(document.querySelector('header')),
    navigation: Boolean(document.querySelector('nav')),
    main: Boolean(document.querySelector('main')),
    skip: document.querySelector('a.skip')?.getAttribute('href'),
  }));
  assert.deepEqual(roles, { banner: true, navigation: true, main: true, skip: '#main' });
  assert.deepEqual(errors, []);
  await page.close();
});

test('axe finds no WCAG 2 A or AA violations in each laboratory', { skip: skip || (!axeSource && 'axe-core is not installed (npm install)') }, async () => {
  const failures = [];
  for (const theme of ['light', 'dark']) {
    for (const id of recordedIds) {
      const { page } = await open(files.all, { hash: `#lab-${id}`, colorScheme: theme });
      await page.locator('.topbar button[aria-label*="theme" i]').first().evaluate((button, want) => {
        const dark = document.documentElement.dataset.theme === 'dark';
        if ((want === 'dark') !== dark) button.click();
      }, theme);
      await page.addScriptTag({ content: axeSource });
      const violations = await page.evaluate(async () => {
        const results = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] } });
        return results.violations.map(violation => ({
          id: violation.id,
          impact: violation.impact,
          help: violation.help,
          nodes: violation.nodes.map(node => node.target.join(' ')),
        }));
      });
      if (violations.length) failures.push({ lab: id, theme, violations });
      await page.close();
    }
  }
  assert.deepEqual(failures, []);
});

test('captures screenshots of every laboratory when requested', { skip: skip || (!process.env.WHAT_IF_SCREENSHOTS && 'WHAT_IF_SCREENSHOTS not set') }, async () => {
  const out = process.env.WHAT_IF_SCREENSHOTS;
  mkdirSync(out, { recursive: true });
  const sizes = { desktop: [1440, 900], tablet: [834, 1112], mobile: [390, 844] };
  for (const theme of ['light', 'dark']) {
    for (const [name, [width, height]] of Object.entries(sizes)) {
      for (const id of recordedIds) {
        const { page, errors } = await open(files.all, { hash: `#lab-${id}`, viewport: { width, height }, colorScheme: theme, reducedMotion: 'reduce' });
        await page.screenshot({ path: join(out, `${id}--${theme}-${name}.png`), fullPage: true });
        assert.deepEqual(errors, [], `${id} ${theme} ${name}`);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        assert.ok(overflow <= 0, `${id} ${theme} ${name} scrolls horizontally by ${overflow}px`);
        await page.close();
      }
    }
  }
});
