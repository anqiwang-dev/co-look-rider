#!/usr/bin/env node
// co-look screenshot checks. usage: node scripts/shots.mjs
// serves the app with vite, then captures the app and the reference lab at 1440x900 in both plates into shots/.
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import { createServer } from 'vite';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'shots');
fs.mkdirSync(out, { recursive: true });

const PAGES = ['rides', 'reports', 'news', 'stats', 'lab'];
const COMPONENTS = [
  'TextLink', 'Button', 'OptionList', 'TextInput', 'Nav', 'KeyHint', 'SummaryList', 'StatStrip', 'MapPlate', 'Marker',
  'LidarSweep', 'Filmstrip', 'PlaceholderFrame', 'Duotone', 'Inspector', 'RideSummary', 'EventInspector', 'SensorReadout',
  'RideList', 'ReportList', 'ReportRow', 'HazardRecord', 'NewsItem', 'ActivityItem', 'StatsField', 'Statement',
  'EmptyLine', 'ProgressLine',
];
const PLATES = ['light', 'dark'];

const server = await createServer({ root, server: { port: 5199, strictPort: true } });
await server.listen();

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

for (const plate of PLATES) {
  // the app
  const page = await ctx.newPage();
  await page.addInitScript((p) => localStorage.setItem('colook-plate', p), plate);
  for (const name of PAGES) {
    await page.goto(`http://localhost:5199/${name}`);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(out, `app-${name}-${plate}.png`) });
  }
  // each lab section alone, for side by side comparison with its reference page
  await page.goto('http://localhost:5199/lab');
  await page.waitForTimeout(300);
  for (const name of COMPONENTS) {
    const el = page.locator(`#${name.toLowerCase()}`);
    await el.screenshot({ path: path.join(out, `app-${name}-${plate}.png`) });
  }
  await page.close();

  // the reference lab
  const ref = await ctx.newPage();
  for (const name of COMPONENTS) {
    const file = path.join(root, 'design', 'reference', 'lab', `${name}.html`);
    await ref.goto(`file://${file}?theme=${plate}`);
    await ref.waitForTimeout(300);
    await ref.screenshot({ path: path.join(out, `ref-${name}-${plate}.png`) });
  }
  await ref.close();

  // the phone composition at 390x844
  const mob = await mobileCtx.newPage();
  await mob.addInitScript((p) => localStorage.setItem('colook-plate', p), plate);
  for (const name of PAGES) {
    await mob.goto(`http://localhost:5199/${name}`);
    await mob.waitForTimeout(300);
    await mob.screenshot({ path: path.join(out, `mobile-${name}-${plate}.png`) });
  }
  await mob.close();
}

await browser.close();
await server.close();
console.log(`wrote screenshots to ${out}`);
