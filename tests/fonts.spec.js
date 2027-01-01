import { test, expect } from '@playwright/test';
import fs from 'node:fs';
// A tiny TTF with a Chinese name, a full-width 字 and a comma low on the left; no vertical punctuation.
const sample = { name: 'sample.ttf', mimeType: 'font/ttf', buffer: fs.readFileSync(new URL('./sample-font.ttf', import.meta.url)) };
const family = page => page.locator('#text').evaluate(el => el.style.fontFamily);

test('two taps from writing to a new font, shown by its own name and used while writing', async ({ page }) => {
 await page.setViewportSize({ width: 440, height: 956 }); await page.goto('./');
 await page.locator('#fonts-button').click(); await expect(page.locator('#page')).toBeVisible();
 const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#import').click()]);
 await chooser.setFiles([sample]);
 await expect(page.locator('#toast')).toContainText('「測試書體」已加入'); await expect(page.locator('.custom-font .font-name')).toHaveText('測試書體');
 await page.locator('#close-fonts').click(); expect(await family(page)).toContain('custom-');
});
test('adding the same font twice keeps one copy, and bad files explain themselves', async ({ page }) => {
 await page.goto('./'); await page.locator('#fonts-button').click();
 await page.locator('#font-file').setInputFiles([sample]); await expect(page.locator('#import')).toBeEnabled(); await expect(page.locator('.custom-font')).toHaveCount(1);
 await page.locator('#font-file').setInputFiles([sample]); await expect(page.locator('#toast')).toContainText('已加入'); await expect(page.locator('.custom-font')).toHaveCount(1);
 await page.locator('#font-file').setInputFiles([{ name: 'fonts.zip', mimeType: 'application/zip', buffer: Buffer.from('PK') }, { name: 'broken.ttf', mimeType: 'font/ttf', buffer: Buffer.from('not a font') }]);
 await expect(page.locator('#toast')).toContainText('請先解壓縮'); await expect(page.locator('#toast')).toContainText('broken.ttf：無法讀取'); await expect(page.locator('.custom-font')).toHaveCount(1);
});
test('font files can be dropped on the window', async ({ page }) => {
 await page.goto('./');
 const data = await page.evaluateHandle(bytes => { const t = new DataTransfer(); t.items.add(new File([new Uint8Array(bytes)], 'sample.ttf')); return t; }, [...sample.buffer]);
 await page.dispatchEvent('body', 'dragenter', { dataTransfer: data }); await expect(page.locator('#drop')).toBeVisible();
 await page.dispatchEvent('body', 'drop', { dataTransfer: data }); await expect(page.locator('#drop')).not.toBeVisible();
 await expect.poll(() => family(page)).toContain('custom-');
});
test('fonts and pages saved by the previous release survive, even beside a damaged font', async ({ page }) => {
 await page.goto('./');
 await page.evaluate(async bytes => {
  const db = await new Promise(r => { const q = indexedDB.open('inkstone', 1); q.onsuccess = () => r(q.result); });
  const tx = db.transaction('fonts', 'readwrite');
  tx.objectStore('fonts').put({ id: 'custom-a-damaged', name: '壞檔', data: new ArrayBuffer(8) });
  tx.objectStore('fonts').put({ id: 'custom-b-old', name: '舊字型', data: new Uint8Array(bytes).buffer });
  await new Promise(r => { tx.oncomplete = r; }); db.close();
  const data = { text: '舊作品，必須保留。', title: '舊標題', orientation: 'vertical', paper: 'sized', size: 'Letter', font: 'custom-b-old', fontSize: 40, spacing: 2, horizontalSpacing: 0, verticalSpacing: 0.1, margin: 80, ink: '#80433a' };
  localStorage.setItem('inkstone-pages-v1', JSON.stringify({ active: 'p1', pages: [{ id: 'p1', data, updated: 1 }, { id: 'p2', data: { ...data, title: '第二', font: 'custom-gone' }, updated: 1 }] }));
 }, [...sample.buffer]);
 await page.reload(); await expect(page.locator('#text')).toHaveValue('舊作品，必須保留。'); await expect.poll(() => family(page)).toContain('custom-b-old');
 await page.locator('#fonts-button').click(); await expect(page.locator('.custom-font')).toHaveCount(2); await expect(page.locator('#font-list')).toContainText('測試書體'); await expect(page.locator('.custom-font').filter({ hasText: '壞檔' })).toContainText('無法讀取'); await page.locator('#close-fonts').click();
 await page.locator('#pages-button').click(); await page.locator('.open-page').filter({ hasText: '第二' }).click(); expect(await family(page)).not.toContain('custom'); await expect(page.locator('#title')).toHaveValue('第二');
});
test('vertical punctuation stays in the imported typeface', async ({ page }) => {
 await page.addInitScript(() => { window.calls = []; const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t, x, y) { window.calls.push({ t, x, y }); return f.call(this, t, x, y); }; });
 await page.goto('./'); await page.locator('#font-file').setInputFiles([sample]); await expect.poll(() => family(page)).toContain('custom-');
 await page.locator('#text').fill('字，字'); await expect.poll(() => page.evaluate(() => window.calls.slice(-3).map(c => c.t).join(''))).toBe('字，字');
 const [a, comma] = await page.evaluate(() => window.calls.slice(-3)); expect(comma.x).toBeGreaterThan(a.x); expect(comma.y - a.y).toBeLessThan(32);
});
test('header fits one row on the narrowest phone', async ({ page }) => {
 await page.setViewportSize({ width: 320, height: 568 }); await page.goto('./');
 expect(await page.locator('header').evaluate(el => el.scrollWidth <= el.clientWidth)).toBeTruthy();
 for (const id of ['#pages-button', '#reset', '#view-toggle', '#fonts-button', '#settings', '#export']) expect((await page.locator(id).boundingBox()).height).toBeGreaterThanOrEqual(44);
});
test('a built-in master font is fetched when chosen, kept, and works offline', async ({ page, context }) => {
 test.setTimeout(90000);
 await page.goto('./'); await page.locator('#fonts-button').click(); await expect(page.locator('.provided-fonts [data-font]')).toHaveCount(8);
 await page.locator('[data-font=master-yan]').click(); await expect.poll(() => family(page), { timeout: 30000 }).toContain('master-yan'); await page.locator('#close-fonts').click();
 await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForFunction(() => !!navigator.serviceWorker.controller);
 await page.locator('#settings').click(); await expect(page.locator('#masters-status')).toContainText('可離線使用', { timeout: 60000 });
 await context.setOffline(true); await page.reload(); await expect.poll(() => family(page)).toContain('master-yan');
});
