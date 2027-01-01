import { test, expect } from '@playwright/test';
// The phone's own choices can't be shown here; this checks when and where the strip behind them appears.
const open = async (page, { dark = true, touch = 5 } = {}) => {
  await page.emulateMedia({ colorScheme: dark ? 'dark' : 'light' });
  await page.addInitScript(points => { Object.defineProperty(navigator, 'platform', { value: 'MacIntel' }); Object.defineProperty(navigator, 'maxTouchPoints', { value: points }); }, touch);
  await page.setViewportSize({ width: 352, height: 760 });
  await page.goto('./');
  await page.locator('#text').fill('祝福大家');
  await page.locator('#text').focus();
};
const compose = (page, word) => page.locator('#text').evaluate((field, word) => {
  field.dispatchEvent(new CompositionEvent('compositionstart'));
  field.dispatchEvent(new CompositionEvent('compositionupdate', { data: word }));
  field.setRangeText(word, field.selectionEnd, field.selectionEnd, 'end');
  field.dispatchEvent(new InputEvent('input', { inputType: 'insertCompositionText', bubbles: true }));
}, word);
test('a dark strip lies behind the phone\'s choices while a word is typed, then goes', async ({ page }) => {
  await open(page); await compose(page, 's');
  const strip = page.locator('#choices');
  await expect(strip).toHaveClass('shown');
  const word = await page.locator('#marks i').boundingBox(), band = await strip.boundingBox();
  expect(band.y).toBeGreaterThanOrEqual(word.y + word.height); expect(band.height).toBeGreaterThan(45);
  await page.locator('#text').evaluate(field => field.dispatchEvent(new CompositionEvent('compositionend')));
  await expect(strip).toHaveClass('shown');
  await expect(strip).not.toHaveClass('shown', { timeout: 3000 });
});
for (const [name, options] of [['light mode', { dark: false }], ['a computer', { touch: 0 }]]) test(`no strip: ${name}`, async ({ page }) => { await open(page, options); await compose(page, 's'); await expect(page.locator('#choices')).not.toHaveClass('shown'); });
