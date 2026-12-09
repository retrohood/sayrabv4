import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const web = 'http://127.0.0.1:5189';
const api = 'http://127.0.0.1:5019/api';
assert.equal(process.env.SAYRAB_QA_ISOLATED, 'yes');
assert.equal(process.env.SAYRAB_QA_API, api);
const entry = process.env.SAYRAB_QA_PLAYWRIGHT;
const { chromium } = await import(entry ? pathToFileURL(entry).href : 'playwright');
const out = process.env.SAYRAB_QA_SCREENSHOTS
  ? resolve(process.env.SAYRAB_QA_SCREENSHOTS)
  : join(dirname(fileURLToPath(import.meta.url)), '../../docs/screenshots');
await mkdir(out, { recursive: true });
const root = '/dashboard/brand-workspace';
const studio = root + '/design-studio';
const suffix = randomUUID();
const password = `Fixture-${randomUUID()}`;
const failures = [];
const metrics = [];
const network = new Map();
const browser = await chromium.launch({ headless: true });

async function check(name, verify) {
  try {
    await verify();
    console.log('PASS', name);
    return true;
  } catch (err) {
    failures.push(name);
    console.log('FAIL', name, '|', err.message.split('\n')[0]);
    return false;
  }
}

async function register(label) {
  const account = { fullName: `QA User ${label}`, email: `browser-${label}-${suffix}@example.test`, password };
  const response = await fetch(api + '/auth/register/fundraiser', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(account),
  });
  assert.equal(response.status, 201);
  const { user, demoMode } = await response.json();
  assert.notEqual(demoMode, true);
  return { ...account, id: user._id };
}

function observe(page) {
  page.setDefaultTimeout(8000);
  const add = (key) => network.set(key, (network.get(key) || 0) + 1);
  page.on('pageerror', () => add('Unhandled page errors'));
  page.on('console', (event) => { if (event.type() === 'error') add('Browser console errors'); });
  page.on('response', (response) => {
    if (response.status() >= 400) {
      const url = new URL(response.url());
      add(`HTTP ${response.status()} ${url.origin === web || url.origin === new URL(api).origin ? url.pathname : url.hostname}`);
    }
  });
  page.on('requestfailed', (request) => {
    const url = new URL(request.url());
    add(`Request failed ${url.origin === web || url.origin === new URL(api).origin ? url.pathname : url.hostname}`);
  });
  return page;
}

async function login(page, account) {
  await page.goto(web + '/auth');
  await page.getByPlaceholder('name@example.com or phone').fill(account.email);
  await page.getByPlaceholder('Enter your password').fill(account.password);
  await page.getByRole('button', { name: /^Sign In as/ }).click();
  await page.waitForURL(/\/dashboard/);
}

async function fixturePng(page) {
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 320;
    const context = canvas.getContext('2d');
    context.fillStyle = '#f7f8f3';
    context.fillRect(0, 0, 480, 320);
    context.fillStyle = '#31455c';
    context.beginPath();
    context.moveTo(137, 38);
    context.lineTo(343, 38);
    context.lineTo(444, 113);
    context.lineTo(400, 159);
    context.lineTo(343, 130);
    context.lineTo(343, 287);
    context.lineTo(137, 287);
    context.lineTo(137, 130);
    context.lineTo(80, 159);
    context.lineTo(36, 113);
    context.closePath();
    context.fill();
    return canvas.toDataURL('image/png').split(',')[1];
  });
  return { name: 'QA garment fixture.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') };
}

try {
  const [accountA, accountB] = await Promise.all([register('A'), register('B')]);
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = observe(await context.newPage());
  const rail = (tab) => tab.getByRole('navigation', { name: 'Studio workflow' });

  await check('Protected Studio redirects anonymous browser navigation', async () => {
    await page.goto(web + studio);
    await page.waitForURL(/\/auth/);
    await page.getByPlaceholder('Enter your password').waitFor();
  });

  assert.ok(await check('Browser login uses the correct registered account and survives refresh', async () => {
    await login(page, accountA);
    await page.goto(web + studio);
    await rail(page).waitFor();
    await page.reload();
    await rail(page).waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('sayrab_current_user_id')), accountA.id);
  }));

  await check('Mouse and keyboard can open and dismiss Sunburst settings', async () => {
    const button = page.getByRole('button', { name: 'Render settings', exact: true });
    await button.focus();
    await page.keyboard.press('Enter');
    const settings = page.getByRole('dialog', { name: 'Render settings' });
    await settings.waitFor();
    assert.equal(await settings.getByLabel('Model', { exact: true }).inputValue(), 'gpt-image-2.6-sunburst');
    await page.keyboard.press('Escape');
    await settings.waitFor({ state: 'hidden' });
  });

  await check('Studio upload saves an account version and creates a Product Builder draft', async () => {
    await page.locator('input[type=file]').setInputFiles(await fixturePng(page));
    await page.getByRole('img', { name: 'Mockup result' }).waitFor();
    await page.getByRole('button', { name: 'Save version' }).click();
    await page.getByText('Version saved to your account.').waitFor();
    await rail(page).getByRole('button', { name: 'Tech Pack' }).click();
    await page.getByRole('button', { name: 'Create draft' }).click();
    await page.getByRole('link', { name: 'Open source version in Design Studio' }).waitFor();
    await page.getByRole('button', { name: 'Save mockups' }).click();
    await page.getByRole('button', { name: 'Measurements', exact: true }).waitFor();
  });

  await check('Saved design remains in History after reload', async () => {
    await page.goto(web + studio);
    await rail(page).getByRole('button', { name: 'History' }).click();
    const history = page.getByRole('dialog', { name: 'Design history' });
    await history.getByRole('button', { name: /QA garment fixture/ }).click();
    await page.getByRole('img', { name: 'Mockup result' }).waitFor();
  });

  for (const width of [375, 768, 1440]) {
    await check(`Studio renders at ${width}px without page-level horizontal overflow`, async () => {
      await page.setViewportSize({ width, height: 900 });
      const start = performance.now();
      await page.goto(web + studio);
      await rail(page).waitFor();
      metrics.push({ route: 'Design Studio', width, readyMs: Math.round(performance.now() - start) });
      await page.screenshot({ path: join(out, `qa-studio-${width}.png`), animations: 'disabled' });
      const layout = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
      assert.ok(layout.document <= layout.viewport + 1, `Document is ${layout.document}px at ${layout.viewport}px`);
    });
  }

  const secondTab = observe(await context.newPage());
  await secondTab.goto(web + studio);
  await rail(secondTab).waitFor();
  await check('Sign out clears local identifiers and prevents back-navigation from showing Studio', async () => {
    await page.getByRole('button', { name: 'Toggle navigation' }).click();
    await page.getByRole('complementary', { name: 'Dashboard sidebar' }).getByRole('button', { name: 'Sign Out' }).click();
    await page.waitForURL(/\/auth/);
    assert.deepEqual(await page.evaluate(() => [
      localStorage.getItem('sayrab_token'), localStorage.getItem('sayrab_current_user_id'),
    ]), [null, null]);
    await page.goBack();
    await page.waitForURL(/\/auth/);
    assert.equal(await rail(page).count(), 0);
  });
  await check('Signing out in one tab closes the protected view in another open tab', async () => {
    await secondTab.waitForURL(/\/auth/, { timeout: 2500 });
    assert.equal(await rail(secondTab).count(), 0);
  });
  await check('Second account does not see the first account’s saved Studio project', async () => {
    await login(page, accountB);
    await page.goto(web + studio);
    await rail(page).getByRole('button', { name: 'History' }).click();
    const history = page.getByRole('dialog', { name: 'Design history' });
    await history.getByText(/No designs yet/).waitFor();
    assert.equal(await history.getByText(/QA garment fixture/).count(), 0);
  });
  const fresh = observe(await browser.newPage({ viewport: { width: 1440, height: 1000 } }));
  await check('First account retrieves its saved design after signing in again in a fresh context', async () => {
    await login(fresh, accountA);
    await fresh.goto(web + studio);
    await rail(fresh).getByRole('button', { name: 'History' }).click();
    await fresh.getByRole('dialog', { name: 'Design history' }).getByRole('button', { name: /QA garment fixture/ }).click();
    await fresh.getByRole('img', { name: 'Mockup result' }).waitFor();
  });
} finally {
  console.log(JSON.stringify({ failures, measurements: metrics, network: Object.fromEntries(network) }));
  await browser.close();
}
if (failures.length) process.exitCode = 1;
