import { test, expect } from '@playwright/test';
for (const [width,height] of [[320,568],[390,844],[430,932],[768,1024]]) {
 test(`writing and export at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height});await page.goto('./');
  const mobile=width<768;
  await expect(page.locator('#text')).toBeVisible();
  if(mobile)expect((await page.locator('#text').boundingBox()).y).toBeLessThan(height/2);
  await page.locator('#text').fill('山水之間\n心有清風');
  await page.locator('#settings').click();
  await page.locator('#direction:not([data-now=horizontal])').dispatchEvent('click');await page.locator('[data-size=Letter]').click();await page.locator('[data-paper=sized]').click();
  if(mobile){
   for(const selector of ['#fontSize','.ink','#direction','[data-size=A4]'])expect((await page.locator(selector).first().boundingBox()).height).toBeGreaterThanOrEqual(44);
  }
  await page.locator('#close-settings').click();
  await expect(page.locator('#page')).toBeVisible();await expect(page.locator('#page')).toHaveJSProperty('width',1224);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  await page.locator('#export').click();await expect(page.locator('#download')).toBeEnabled();await expect(page.locator('#export-details')).toContainText('2550 × 3300');
  const box=await page.locator('#export-dialog').boundingBox();expect(box.width).toBeLessThanOrEqual(width);expect(box.height).toBeLessThanOrEqual(height);
  await page.locator('#close-dialog').click();
  await expect(page.locator('#text')).toHaveValue('山水之間\n心有清風');
  await page.reload();await expect(page.locator('#text')).toHaveValue('山水之間\n心有清風');
 });
}
test('settings preserve writing through rotation and return to the writing on close',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('./');
 await expect(page.locator('#font-list')).not.toBeVisible();
 await page.screenshot({path:'test-results/screens/minimal-write.png',fullPage:true});
 await page.locator('#settings').click();await expect(page.locator('#settings-dialog')).toBeVisible();
 await page.screenshot({path:'test-results/screens/minimal-settings.png',fullPage:true});
 await expect(page.locator('#page')).toBeVisible();
 await page.keyboard.press('Escape');await expect(page.locator('#settings-dialog')).not.toBeVisible();await expect(page.locator('#text')).toBeFocused();
 await expect(page.locator('#page')).toHaveJSProperty('width',1191);await page.screenshot({path:'test-results/screens/minimal-preview.png',fullPage:true});
 await page.setViewportSize({width:844,height:390});await expect(page.locator('#page')).toBeVisible();await page.locator('#settings').click();await page.locator('[data-font="Noto Sans SC"]').click();await page.keyboard.press('Escape');
 await page.locator('#settings').click();await expect(page.locator('[data-size=A4]')).toBeVisible();
 await page.setViewportSize({width:390,height:844});await expect(page.locator('#settings-dialog')).toBeVisible();await page.locator('#close-settings').click();await expect(page.locator('#page')).toBeVisible();
 await page.setViewportSize({width:1440,height:1080});await expect(page.locator('#text')).toBeVisible();await expect(page.locator('#text')).toHaveCSS('font-family',/Noto Sans SC/);await page.screenshot({path:'test-results/screens/minimal-desktop.png',fullPage:true});
});
// An iPhone whose Safari page zoom is 125% reports visualViewport.scale 1.25 at rest.
test('the app is exactly as tall as the screen, whatever page zoom the phone reports',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(VisualViewport.prototype,'scale',{get:()=>1.25}));
 await page.setViewportSize({width:352,height:715});await page.goto('./');
 for(const focus of [false,true]){
  if(focus)await page.locator('#text').focus();
  await expect.poll(async()=>{const bar=await page.locator('.bar').boundingBox();return Math.round(bar.y+bar.height);}).toBe(715);
  expect(Math.round((await page.locator('header').boundingBox()).y)).toBe(0);
  expect(await page.evaluate(()=>document.documentElement.scrollHeight)).toBe(715);
 }
});
test('while the keyboard is open there is one row, paper as wide as the screen, and the caret in view',async({page})=>{
 for(const width of [320,352,440]){
  await page.setViewportSize({width,height:715});await page.goto('./?keyboard=380');
  await expect(page.locator('#settings')).toBeVisible();await page.locator('#text').focus();
  await expect(page.locator('#settings')).not.toBeVisible();await expect(page.locator('#pages-button')).toBeVisible();
  const header=await page.locator('header').boundingBox(),name=await page.locator('#pages-button').boundingBox();
  for(const button of await page.locator('.bar button').all()){const b=await button.boundingBox();expect(b.y).toBeGreaterThanOrEqual(header.y);expect(b.y+b.height).toBeLessThanOrEqual(header.y+header.height);expect(b.x).toBeGreaterThanOrEqual(name.x+name.width);expect(b.x+b.width).toBeLessThanOrEqual(width);expect(Math.min(b.width,b.height)).toBeGreaterThanOrEqual(44);}
  await expect.poll(async()=>(await page.locator('.sheet').boundingBox()).width).toBeGreaterThanOrEqual(width-30);
  await page.keyboard.press('Control+End');const caret=await page.locator('#caret').boundingBox();expect(caret.y).toBeGreaterThanOrEqual(header.height);expect(caret.y).toBeLessThan(380);
  await page.locator('[data-align=center]').click();await expect(page.locator('#text')).toBeFocused();
  await page.locator('#text').blur();await expect(page.locator('#settings')).toBeVisible();
 }
});
test('on a phone the paper fills the space between header and bar, with no sheet and no side scrolling',async({page})=>{
 for(const width of [320,352,440]){
  await page.setViewportSize({width,height:715});await page.goto('./?keyboard=380');
  for(const now of ['vertical','horizontal'])for(const size of ['A4','Letter']){
   await page.locator('#direction').evaluate((b,now)=>{if(b.dataset.now!==now)b.click();},now);await page.locator(`[data-size=${size}]`).dispatchEvent('click');
   const area=await page.locator('.workspace').boundingBox(),paper=await page.locator('#page').boundingBox();
   expect(Math.abs(paper.x-area.x)).toBeLessThan(1);expect(Math.abs(paper.y-area.y)).toBeLessThan(1);expect(paper.width).toBeGreaterThan(area.width-1);expect(paper.height).toBeGreaterThan(area.height-1);
   expect(await page.locator('.workspace').evaluate(a=>a.scrollWidth-a.clientWidth)).toBeLessThanOrEqual(0);
  }
  await expect(page.locator('.sheet')).toHaveCSS('box-shadow','none');
 }
});
