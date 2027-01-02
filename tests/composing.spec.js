import { test, expect } from '@playwright/test';
// On an iPhone the word being typed has one line under it, the one that is drawn; its own is hidden.
for (const [name, touch, hidden] of [['an iPad', 5, true], ['a computer', 0, false]]) test(`the line under a word being typed: ${name}`, async ({ page }) => {
  await page.addInitScript(points => { Object.defineProperty(navigator, 'platform', { value: 'MacIntel' }); Object.defineProperty(navigator, 'maxTouchPoints', { value: points }); }, touch);
  await page.goto('./');
  const field = page.locator('#text');
  await field.fill('祝福大家'); await field.focus();
  await field.evaluate(field => {
    field.dispatchEvent(new CompositionEvent('compositionstart'));
    field.setRangeText('s', field.selectionEnd, field.selectionEnd, 'end');
    field.dispatchEvent(new InputEvent('input', { inputType: 'insertCompositionText', bubbles: true }));
  });
  await expect(page.locator('#marks i')).toHaveCount(1);
  expect(await field.evaluate(field => field.classList.contains('composing'))).toBe(hidden);
  await field.evaluate(field => field.dispatchEvent(new CompositionEvent('compositionend')));
  await expect(page.locator('#marks i')).toHaveCount(0);
  await expect(field).not.toHaveClass(/composing/);
});
