import { test, expect } from '@playwright/test';
import fs from 'node:fs';
test('writing, persistence, page dimensions, overflow and mobile layout',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('./');await expect(page.locator('#page')).toHaveJSProperty('width',1191);
 await page.locator('#text').fill('山水之間\n心有清風');await page.locator('#settings').click();await page.locator('#direction:not([data-now=horizontal])').dispatchEvent('click');await page.locator('#close-settings').click();await page.reload();
 await expect(page.locator('#text')).toHaveValue('山水之間\n心有清風');await expect(page.locator('#direction')).toHaveAttribute('data-now','horizontal');
 await page.locator('#export').click();await expect(page.locator('#download')).toBeEnabled();await expect(page.locator('#export-details')).toContainText('2480 × 3508');
 const downloadPromise=page.waitForEvent('download');await page.locator('#download').click();const d=await downloadPromise;const b=fs.readFileSync(await d.path());expect(b.readUInt32BE(16)).toBe(2480);expect(b.readUInt32BE(20)).toBe(3508);
 await expect(page.locator('#copy-picture')).toBeEnabled();await page.locator('#close-dialog').click();
 await page.locator('#settings').click();await page.locator('[data-size="Letter"]').click();await page.locator('[data-paper="sized"]').click();await page.locator('#close-settings').click();await page.locator('#export').click();await expect(page.locator('#download')).toBeEnabled();await expect(page.locator('#export-details')).toContainText('2550 × 3300');await page.locator('#close-dialog').click();
 await page.locator('#text').fill('墨'.repeat(3000));await expect(page.locator('#overflow')).toContainText('紙張已滿');await page.locator('#export').click();await expect(page.locator('#export-status')).toContainText('文字超出一頁');await expect(page.locator('#download')).toBeDisabled();await page.locator('#close-dialog').click();
 await page.locator('#text').fill('山水之間\n心有清風');await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);await page.screenshot({path:'test-results/screens/mobile.png',fullPage:true});expect(errors).toEqual([]);
});
test('imported font persists and can be removed',async({page})=>{
 await page.goto('./');await page.locator('#settings').click();const fontDir='node_modules/@fontsource/noto-serif-sc/files/';const file=fs.readdirSync(fontDir).find(f=>f.endsWith('.woff2'));await page.locator('#font-file').setInputFiles(fontDir+file);await expect(page.locator('.custom-font')).toHaveCount(1);const chosen=page.locator('[data-font][aria-pressed=true]');const font=await chosen.getAttribute('data-font');expect(font).toContain('custom-');await page.reload();await expect(page.locator('#text')).toHaveCSS('font-family',new RegExp(font));await page.locator('#settings').click();await expect(page.locator('.custom-font')).toHaveCount(1);await expect(chosen).toHaveAttribute('data-font',font);page.once('dialog',d=>d.accept());await page.locator('.custom-font .remove').click();await expect(page.locator('.custom-font')).toHaveCount(0);await expect(chosen).toHaveAttribute('data-font','Noto Serif SC');await page.reload();await page.locator('#settings').click();await expect(page.locator('[data-font]')).toHaveCount(8);
});
test('default desktop',async({page})=>{await page.setViewportSize({width:1440,height:1080});await page.goto('./');await page.waitForFunction(()=>document.querySelector('#page').width>1000);await page.screenshot({path:'test-results/screens/desktop.png',fullPage:true});});

test('native file sharing passes the generated PNG',async({page})=>{
 await page.addInitScript(()=>{Object.defineProperty(navigator,'canShare',{value:()=>true,configurable:true});Object.defineProperty(navigator,'share',{value:async(data)=>{window.shared={name:data.files[0].name,type:data.files[0].type,size:data.files[0].size};},configurable:true});});
 await page.goto('./');await page.locator('#export').click();await expect(page.locator('#share')).toBeEnabled();await expect(page.locator('#copy-picture')).toBeHidden();await page.locator('#share').click();const shared=await page.evaluate(()=>window.shared);expect(shared.type).toBe('image/png');expect(shared.size).toBeGreaterThan(1000);await expect(page.locator('#export-status')).toBeEmpty();
});
for (const [name, agent, platform, touch, one] of [['iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)', 'iPhone', 5, true], ['iPad', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 5, true], ['Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 0, false], ['Android', 'Mozilla/5.0 (Linux; Android 16)', 'Linux armv81', 5, false]]) test(`${name}: ${one ? 'one button saves and shares' : 'the picture can be downloaded and shared'}`, async ({ page }) => {
  await page.addInitScript(values => {
    for (const [key, value] of Object.entries(values)) Object.defineProperty(navigator, key, { value, configurable: true });
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
    Object.defineProperty(navigator, 'share', { value: async data => { window.shared = Object.keys(data); }, configurable: true });
  }, { userAgent: agent, platform, maxTouchPoints: touch });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('./');
  await page.locator('#export').click();
  await expect(page.locator('#share')).toBeEnabled();
  await expect(page.locator('#share')).toHaveText(one ? '儲存或分享圖片' : '用 WhatsApp 或其他軟件分享');
  await expect(page.locator('#download')).toBeVisible({ visible: !one });
  await page.locator('#share').click();
  expect(await page.evaluate(() => window.shared)).toEqual(one ? ['files'] : ['files', 'title']);
});
test('a computer browser without a share window: the picture is copied, then pasted',async({page})=>{
 await page.addInitScript(()=>{window.copied=[];Object.defineProperty(navigator,'clipboard',{value:{write:async items=>{if(window.refuse)throw new Error('no');window.copied.push(...items[0].types);}},configurable:true});});
 await page.goto('./');await page.locator('#export').click();await expect(page.locator('#copy-picture')).toBeEnabled();
 await page.evaluate(()=>{window.refuse=true;});await page.locator('#copy-picture').click();await expect(page.locator('#export-status')).toContainText('請先下載');
 await page.evaluate(()=>{window.refuse=false;});await page.locator('#copy-picture').click();await expect(page.locator('#export-status')).toContainText('貼上');await expect(page.locator('#export-status a')).toHaveCount(2);
 expect(await page.evaluate(()=>window.copied)).toEqual(['image/png']);await page.locator('#close-dialog').click();
});
test('sizes reach from small print to one character that fills the paper', async ({ page }) => {
  await page.goto('./');
  await page.locator('#text').fill('福');
  await page.locator('#settings').click();
  await page.locator('#fontSize').press('End');
  await expect(page.locator('#fontSize-value')).toHaveText('600');
  await expect(page.locator('#overflow')).toHaveText('');
  await page.locator('#fontSize').press('Home');
  await expect(page.locator('#fontSize-value')).toHaveText('18');
});
test('粗細 thickens the writing without moving it, on the paper and in the picture', async ({ page }) => {
  await page.goto('./');
  await page.locator('#text').fill('愛龍靈');
  await page.locator('#settings').click();
  const dark = () => page.locator('#page').evaluate(canvas => {
    const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    let count = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] < 120) count++;
    return count;
  });
  await expect(page.locator('#weight-value')).toHaveText('0');
  const caret = await page.locator('#text').boundingBox(), before = await dark();
  await page.locator('#weight').press('End');
  await expect(page.locator('#weight-value')).toHaveText('10');
  await expect.poll(dark).toBeGreaterThan(before * 1.2);
  expect(await page.locator('#text').boundingBox()).toEqual(caret);
});
