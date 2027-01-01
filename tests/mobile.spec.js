import { test, expect } from '@playwright/test';
for (const [width,height] of [[320,568],[390,844],[430,932],[768,1024]]) {
 test(`writing and export at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height});await page.goto('./');
  const mobile=width<768;
  await expect(page.locator('#text')).toBeVisible();
  if(mobile)expect((await page.locator('#text').boundingBox()).y).toBeLessThan(height/2);
  await page.locator('#text').fill('山水之間\n心有清風');
  await page.locator('#settings').click();
  await page.locator('[data-direction=horizontal]').click();await page.locator('[data-size=Letter]').click();await page.locator('[data-paper=sized]').click();
  if(mobile){
   for(const selector of ['#font','#fontSize','.ink','[data-direction=vertical]','[data-size=A4]'])expect((await page.locator(selector).first().boundingBox()).height).toBeGreaterThanOrEqual(44);
  }
  await page.locator('#close-settings').click();
  {await page.locator('#view-toggle').click();
  }
  await expect(page.locator('#page')).toBeVisible();await expect(page.locator('#paper-caption')).toContainText('美式信紙');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  await page.locator('#export').click();await expect(page.locator('#download')).toBeEnabled();await expect(page.locator('#export-details')).toContainText('2550 × 3300');
  const box=await page.locator('#export-dialog').boundingBox();expect(box.width).toBeLessThanOrEqual(width);expect(box.height).toBeLessThanOrEqual(height);
  await page.locator('#close-dialog').click();
  await page.locator('#view-toggle').click();await expect(page.locator('#text')).toHaveValue('山水之間\n心有清風');
  await page.reload();await expect(page.locator('#text')).toHaveValue('山水之間\n心有清風');
 });
}
test('settings preserve writing through rotation and return focus on close',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('./');
 await expect(page.locator('#font')).not.toBeVisible();
 await page.screenshot({path:'/workspace/ChineseEditor/minimal-write.png',fullPage:true});
 await page.locator('#settings').click();await expect(page.locator('#settings-dialog')).toBeVisible();
 await page.screenshot({path:'/workspace/ChineseEditor/minimal-settings.png',fullPage:true});
 await page.locator('#font').selectOption('Noto Sans SC');
 await page.keyboard.press('Escape');await expect(page.locator('#settings-dialog')).not.toBeVisible();await expect(page.locator('#settings')).toBeFocused();
 await page.locator('#view-toggle').click();await expect(page.locator('#page')).toHaveJSProperty('width',1191);await page.screenshot({path:'/workspace/ChineseEditor/minimal-preview.png',fullPage:true});
 await page.setViewportSize({width:844,height:390});await expect(page.locator('#page')).toBeVisible();await expect(page.locator('.paper-controls')).not.toBeVisible();
 await page.locator('#settings').click();await expect(page.locator('#settings-dialog .paper-controls')).toBeVisible();await expect(page.locator('#font')).toHaveValue('Noto Sans SC');
 await page.setViewportSize({width:390,height:844});await expect(page.locator('#settings-dialog')).toBeVisible();await page.locator('#close-settings').click();await expect(page.locator('#page')).toBeVisible();
 await page.setViewportSize({width:1440,height:1080});await page.locator('#view-toggle').click();await expect(page.locator('#text')).toBeVisible();await expect(page.locator('.paper-controls')).not.toBeVisible();await page.screenshot({path:'/workspace/ChineseEditor/minimal-desktop.png',fullPage:true});
});
