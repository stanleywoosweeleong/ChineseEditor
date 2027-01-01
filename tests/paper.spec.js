import { test, expect } from '@playwright/test';
// Writing happens on the paper itself: the caret, selection and alignment follow what is drawn.
const caret = page => page.locator('#caret').boundingBox();
const selection = page => page.locator('#text').evaluate(t => [t.selectionStart, t.selectionEnd]);

test('typing starts at once, and the caret moves down a vertical column', async ({ page }) => {
 await page.goto('./'); await page.locator('#reset').click(); await expect(page.locator('#text')).toBeFocused(); await expect(page.locator('#caret')).toHaveCSS('animation-name', 'none');
 const start = await caret(page); await page.keyboard.type('山水'); const end = await caret(page);
 expect(end.y).toBeGreaterThan(start.y); expect(Math.abs(end.x - start.x)).toBeLessThan(1);
 await page.keyboard.press('Enter'); expect((await caret(page)).x).toBeLessThan(start.x);
 await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowUp'); expect((await selection(page))[1]).toBeLessThan(3);
});
test('a click places the caret and a drag selects', async ({ page }) => {
 await page.goto('./'); await page.locator('#text').fill('天地玄黃宇宙洪荒'); await page.keyboard.press('Home'); const top = await caret(page);
 await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); const third = await caret(page), x = top.x + top.width / 2;
 await page.mouse.click(x, top.y + 1); expect(await selection(page)).toEqual([0, 0]);
 await page.mouse.move(x, top.y + 1); await page.mouse.down(); await page.mouse.move(x, third.y + 2); await page.mouse.up();
 expect(await selection(page)).toEqual([0, 2]); await expect(page.locator('#marks .selected')).toHaveCount(1);
});
test('alignment belongs to the paragraph, is kept, and leaves older pages as they were', async ({ page }) => {
 await page.goto('./'); await expect(page.locator('[data-align=start]')).toHaveAttribute('aria-pressed', 'true');
 await page.locator('#text').fill('題目\n內文第一行'); await page.keyboard.press('Control+Home'); await page.locator('[data-align=center]').click();
 await expect(page.locator('[data-align=center]')).toHaveAttribute('aria-pressed', 'true'); await expect(page.locator('#text')).toBeFocused();
 const aligns = () => page.evaluate(() => JSON.parse(localStorage.getItem('inkstone-pages-v1')).pages[0].data.aligns);
 expect(await aligns()).toEqual(['center']); await page.reload(); await page.keyboard.type('。'); expect(await aligns()).toEqual(['center']);
});
test('the bar fits the narrowest phone in one row and changes direction without moving the caret', async ({ page }) => {
 await page.setViewportSize({ width: 320, height: 568 }); await page.goto('./');
 const tops = await page.locator('.bar button').evaluateAll(all => all.map(b => b.getBoundingClientRect()).map(r => [r.top, r.left >= 0 && r.right <= innerWidth]));
 expect(new Set(tops.map(t => t[0])).size).toBe(1); expect(tops.every(t => t[1])).toBe(true);
 await page.locator('#text').fill('題目\n內文第一行'); await page.keyboard.press('Control+Home'); await page.locator('[data-align=center]').click();
 await page.locator('#direction:not([data-now=horizontal])').click(); await expect(page.locator('#direction')).toHaveAttribute('data-now','horizontal');
 expect(await selection(page)).toEqual([0, 0]); await expect(page.locator('#text')).toBeFocused(); await expect(page.locator('[data-align=center]')).toHaveAttribute('aria-pressed', 'true');
});
for (const [width, height] of [[1280, 800], [390, 844], [320, 568], [844, 390]]) test(`the export window previews the file itself and keeps its size at ${width}x${height}`, async ({ page }) => {
 await page.setViewportSize({ width, height }); await page.goto('./');
 await page.locator('#export').click(); const before = await page.locator('.export-page').boundingBox();
 await expect(page.locator('#download')).toBeEnabled(); await expect(page.locator('#export-image')).toBeVisible();
 expect(await page.locator('.export-page').boundingBox()).toEqual(before);
 await expect.poll(() => page.locator('#export-image').evaluate(i => [i.naturalWidth, i.naturalHeight])).toEqual([2480, 3508]);
 for (const id of ['#download', await page.locator('#copy-picture').isVisible() ? '#copy-picture' : '#share', '.export-page']) await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
});
