// npm run test:browser opens headless Edge on Windows against a disposable database.
// This suite tests real clicks and network requests in addition to the HTTP tests.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { startFixture } from './fixture.js';
import { seed } from '../scripts/seed.js';
import { dayKey } from '../utils/dates.js';
import Problem from '../models/Problem.js';

const fixture = await startFixture();
let browser;
try {
  await mkdir('test-results', { recursive: true });
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', error => { console.error(error.message); errors.push(error.message); });
  page.on('console', message => {
    if (['error', 'warning'].includes(message.type())) errors.push(message.text());
  });
  const click = selector => page.locator(selector).first().click();
  const shot = name => page.screenshot({ path: `test-results/${name}.png`, fullPage: true });

  // Check multiple widths for page overflow, while allowing the heatmap to scroll internally.
  async function checkWidth(width) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(320);
    const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(scroll <= width, `Page width ${scroll} exceeds ${width} on ${page.url()}`);
  }

  await page.goto(fixture.url);
  await page.waitForSelector('#account');
  await shot('login');
  await click('a[href="/register.html"]');
  await page.fill('[name=name]', 'Grace Hopper');
  await page.fill('[name=email]', 'grace@example.com');
  await page.fill('#password', 'CodeTrackTest42');
  await click('[type=submit]');
  await page.getByText('No problems yet').waitFor();
  await shot('empty');
  await click('[data-action=add]');
  await page.fill('#editor [name=title]', 'Two Sum');
  await page.selectOption('#editor [name=topic]', 'Arrays');
  await page.selectOption('#editor [name=status]', 'Solved');
  await page.fill('#editor [name=notes]', '<b>Use a map</b>');
  await click('#editor [type=submit]');
  await page.getByText('Two Sum').waitFor();
  await click('nav [href="#problems"]');
  await page.fill('[name=search]', 'missing');
  await page.getByText('No matching problems').waitFor();
  await click('[type=reset]');
  await click('[data-action=bookmark]');
  await page.waitForSelector('[data-action=bookmark].active');
  await click('nav [href="#bookmarks"]');
  await click('[data-action=detail]');
  await page.getByText('<b>Use a map</b>').waitFor();
  await click('#popup [data-action=edit]');
  await page.fill('#editor [name=title]', 'Two Sum II');
  await click('#editor [type=submit]');
  await page.getByText('Two Sum II').waitFor();
  await click('[data-action=schedule]');
  await page.fill('#schedule input', dayKey());
  await click('#schedule .primary');
  await page.waitForSelector('.badge.Revision');
  await click('nav [href="#revision"]');
  await click('[aria-label="Complete revision"]');
  await page.waitForSelector('.revision-row', { state: 'detached' });
  await click('nav [href="#problems"]');
  await page.waitForSelector('.badge.Solved');
  await click('[data-action=delete]');
  await click('[data-action=confirm]');
  await page.getByText('No matching problems').waitFor();
  await click('[data-action=logout]');
  await page.waitForSelector('#account');
  console.log('Passed registration, empty state, CRUD, search, bookmarks, revisions and logout.');

  await seed();
  await seed();
  assert.equal(await Problem.countDocuments(), 25);
  await page.fill('[name=email]', 'demo@codetrack.test');
  await page.fill('#password', 'DemoTrack!25');
  await click('[type=submit]');
  await page.waitForSelector('.compact');
  await click('header button');
  await page.reload();
  await page.waitForSelector('body.collapsed .compact');
  await click('header button');
  await page.selectOption('#range', '30');
  await shot('dashboard');
  await click('nav [href="#problems"]');
  await page.selectOption('#filters [name=difficulty]', 'Hard');
  await page.waitForFunction(() => document.querySelectorAll('tbody tr').length === 4);
  await click('[type=reset]');
  await click('[data-page="1"]:enabled');
  await page.getByText(/Page 2/).waitFor();
  await shot('library');
  await checkWidth(375);
  await shot('mobile-list');
  await click('header button');
  await click('nav [href="#analytics"]');
  await page.waitForSelector('#topics');
  await checkWidth(375);
  await shot('mobile-analytics');
  await checkWidth(1440);
  await shot('analytics');
  await click('nav [href="#profile"]');
  await page.getByText('demo@codetrack.test').waitFor();
  await click('nav [href="#dashboard"]');
  await page.waitForSelector('.compact');
  for (const width of [1200, 1024, 820, 768, 390, 320]) await checkWidth(width);
  await shot('mobile');
  await click('[data-action=add]');
  await page.waitForSelector('#editor[open]');
  await shot('mobile-form');
  assert.deepEqual(errors, []);
  console.log('Passed repeatable seed, login, filters, pagination, analytics, profile, responsive checks and console checks.');
} catch (error) {
  const page = browser?.contexts()[0]?.pages()[0];
  if (page) {
    console.log(await page.locator('body').innerText());
    await page.screenshot({ path: 'test-results/failure.png' });
  }
  throw error;
} finally {
  await browser?.close();
  await fixture.close();
}
