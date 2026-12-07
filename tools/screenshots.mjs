// Regenerates the documentation images in docs/media from the recorded
// evidence. Needs Playwright (npm install) and Chromium; set CHROME_PATH to
// use an installed Chrome.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const skill = join(repo, 'flutter-what-if');
const { renderReport, readRecord } = await import(join(skill, 'scripts', 'report.mjs'));
const { galleryIndex } = await import(join(skill, 'scripts', 'gallery.mjs'));

const shots = [
  { name: 'state-ownership-desktop', lab: 'state-ownership', size: [1440, 900], theme: 'light' },
  { name: 'contracts-desktop-dark', lab: 'state-ownership', size: [1440, 900], theme: 'dark', section: 'contracts' },
  { name: 'keys-replay-desktop', lab: 'keys-identity', size: [1440, 900], theme: 'light', section: 'replay' },
  { name: 'counterexample-desktop-dark', lab: 'async-race', size: [1440, 900], theme: 'dark', section: 'counterexample' },
  { name: 'break-even-tablet', lab: 'break-even', size: [834, 1112], theme: 'light', section: 'break-even' },
  { name: 'graph-desktop', lab: 'provider-subscription', size: [1440, 900], theme: 'light', section: 'graph' },
  { name: 'provider-mobile-dark', lab: 'provider-subscription', size: [390, 844], theme: 'dark' },
  { name: 'architecture-desktop', lab: 'architecture-comparison', size: [1440, 900], theme: 'light' },
  { name: 'rendering-replay-dark', lab: 'rebuild-rendering', size: [1440, 900], theme: 'dark', section: 'replay' },
  { name: 'gallery-desktop', gallery: true, size: [1440, 900], theme: 'light' },
];

const out = join(repo, 'docs', 'media');
mkdirSync(out, { recursive: true });
const scratch = mkdtempSync(join(os.tmpdir(), 'what-if-shots-'));
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
try {
  const ids = ['architecture-comparison', 'async-race', 'break-even', 'keys-identity', 'provider-subscription', 'rebuild-rendering', 'refactoring-counterexample', 'state-ownership'];
  const records = await Promise.all(ids.map(id => readRecord(join(skill, 'assets', 'recorded', `${id}.json`))));
  const reportFile = join(scratch, 'report.html');
  writeFileSync(reportFile, await renderReport(records));
  const galleryFile = join(scratch, 'index.html');
  writeFileSync(galleryFile, galleryIndex(records));

  for (const shot of shots) {
    const [width, height] = shot.size;
    const page = await browser.newPage({ viewport: { width, height }, colorScheme: shot.theme, reducedMotion: 'reduce' });
    await page.goto(`file://${shot.gallery ? galleryFile : `${reportFile}#lab-${shot.lab}`}`);
    if (!shot.gallery) {
      await page.locator('main section').first().waitFor();
      if (shot.section) {
        await page.addStyleTag({ content: '.topbar { position: static !important; }' });
        await page.locator(`#${shot.section}`).evaluate(element => element.scrollIntoView());
      }
    }
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(out, `${shot.name}.png`) });
    await page.close();
    console.log(`docs/media/${shot.name}.png`);
  }
} finally {
  await browser.close();
  rmSync(scratch, { recursive: true, force: true });
}
