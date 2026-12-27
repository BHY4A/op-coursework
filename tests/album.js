// Отдельный браузерный тест. Запуск с установленными Chrome и playwright-core: node tests/album.js
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

async function check(browser, no, studio) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: studio ? 'dark' : 'light' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route(/^https?:/, route => route.abort());
  const url = pathToFileURL(path.resolve(__dirname, '../index.html'));
  url.hash = 'n' + no + (studio ? '-data' : '-kompas');
  if (studio) url.searchParams.set('style', 'studio');
  await page.goto(url.href);
  if (studio) await page.locator('#rail [data-st-action="drawings"]').click();
  const cards = page.locator('#dwg [data-dw]');
  await cards.first().waitFor({ timeout: 180000 });
  assert.deepEqual(errors, []);

  // Дополнительная схема открывается отдельно и не меняет связь карточек с листами.
  await page.locator('.drive-scheme .dw-card').click();
  await page.locator('dialog.drive-diagram[open]').waitFor();
  await page.keyboard.press('Escape');
  const count = await cards.count();
  assert.ok(count > 1);
  for (const card of await cards.all()) {
    const label = await card.getAttribute('aria-label');
    await card.click();
    await page.locator('.dw-over .dw-big svg').first().waitFor({ timeout: 5000 });
    assert.equal('Открыть лист ' + await page.locator('.dw-over').getAttribute('aria-label'), label);
    await page.locator('#dwx').click();
  }
  if (no === 19) {
    // На узком экране у увеличенного листа есть своя остановка Tab.
    // Переход вперёд и назад не должен уводить фокус за модальное окно.
    await page.setViewportSize({ width: 375, height: 812 });
    const sheet = cards.last();
    await sheet.click();
    await page.locator('#dwzoom').click();
    await page.locator('#dwx').focus();
    await page.keyboard.press('Tab');
    assert.equal(await page.locator('.dw-big.zoom:focus').count(), 1);
    await page.keyboard.press('Tab');
    assert.equal(await page.locator('.dw-bar :focus').count(), 1);
    await page.keyboard.press('Shift+Tab');
    assert.equal(await page.locator('.dw-big.zoom:focus').count(), 1);
    await page.keyboard.press('Escape');
    assert.ok(await sheet.evaluate(el => document.activeElement === el));
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  const guides = ['Привод', 'Редуктор', 'Рама'];
  if (no === 19) guides.push('Зажим', 'Муфта');
  if (no === 24) guides.push('Вал с барабаном');
  for (const name of guides) {
    await page.locator('.drive-intro').getByRole('button', { name, exact: true }).click();
    const row = page.locator('.guide-row').first();
    await row.click();
    assert.equal(await row.getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('.guide-pin.is-lit').getAttribute('data-part'), await row.getAttribute('data-part'));
    await page.keyboard.press('Escape');
    await page.locator('.dw-over').waitFor({ state: 'detached' });
  }
  if (no === 19) {
    // Старая настройка угла меняется по запросу, без сброса других полей.
    await page.evaluate(() => localStorage.setItem('op-state', JSON.stringify({
      P: { listNo: 19, task: 3, v: 9, O: { chainAngle: 20, tauIII: 22 } }
    })));
    url.searchParams.set('check', 'old');
    url.hash = 'n19-data';
    await page.goto(url.href);
    assert.equal(await page.locator('#f-chainAngle').inputValue(), '20');
    await page.locator('#chain-horizontal').click();
    assert.equal(await page.locator('#f-chainAngle').inputValue(), '0');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('op-state')).P.O.tauIII), 22);
  }
  assert.deepEqual(errors, []);
  await page.close();
  console.log('№ ' + no + ' · открыты все листы (' + count + '), схема и узлы');
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    await check(browser, 19, false);
    await check(browser, 4, true);
    await check(browser, 24, false);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
