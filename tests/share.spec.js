import { test, expect } from '@playwright/test';
const WOO='Woo Brothers · woobrothers.my',ADDRESS='https://stanleywoosweeleong.github.io/ChineseEditor/';
test('the share box passes on the app itself, in the Woo Brothers order',async({page,request})=>{
 const raw=await (await request.get('./')).text();
 expect(raw).toContain('href="https://woobrothers.my/"');expect(raw).toMatch(/name="description"[^>]*Woo Brothers/);expect(raw).not.toContain('nofollow');
 const picture=await request.get('/ChineseEditor/'+raw.match(/og:image" content="[^"]*ChineseEditor\/([^"]+)"/)[1]);expect(picture.ok()).toBeTruthy();
 await page.goto('./');await page.locator('#settings').click();await page.locator('#share-app').click();const box=page.locator('#share-view');
 await expect(box.locator('.qr-box svg')).toBeVisible();await expect(box.locator('.woo a')).toHaveText(WOO);await expect(box.locator('#share-url')).toHaveText(ADDRESS);
 const message=new URL(await box.locator('#share-whatsapp').getAttribute('href'));expect(message.origin).toBe('https://wa.me');expect(message.searchParams.get('text')).toContain('\n'+ADDRESS);
 const tops=await box.evaluate(el=>['.qr-box','.woo','#share-url','#share-whatsapp','#share-copy'].map(s=>el.querySelector(s).getBoundingClientRect().top));expect([...tops].sort((a,b)=>a-b)).toEqual(tops);
 await expect(box.locator('.qr-box')).toBeInViewport({ratio:1});
 const panel=page.locator('#settings-dialog'),top=()=>panel.locator('.panel-body').first().evaluate(el=>el.scrollTop);
 await expect(page.locator('#settings-heading')).toHaveText('分享軟件');await page.locator('#share-back').click();
 await expect(box).toBeHidden();await expect(page.locator('#settings-heading')).toHaveText('設定');await expect(page.locator('#share-app')).toBeFocused();await expect(page.locator('#share-app')).toBeInViewport();expect(await top()).toBeGreaterThan(0);
 await page.locator('#share-app').click();await page.keyboard.press('Escape');await expect(box).toBeHidden();await expect(panel).toBeVisible();await page.keyboard.press('Escape');await expect(panel).toBeHidden();
 await page.locator('#settings').click();await page.locator('#share-app').click();await page.locator('#close-settings').click();await expect(panel).toBeHidden();
 await page.locator('#settings').click();await expect(box).toBeHidden();await expect(page.locator('#font-list')).toBeVisible();expect(await top()).toBe(0);
});
for(const [width,height] of [[320,568],[390,664],[844,390],[1280,720]])test(`the share box fits ${width} x ${height}`,async({page})=>{
 await page.setViewportSize({width,height});await page.goto('./');await page.locator('#settings').click();await page.locator('#share-app').click();
 expect(await page.locator('#share-view').evaluate(el=>el.scrollWidth<=el.clientWidth&&el.querySelector('.woo a').getClientRects().length===1)).toBeTruthy();
 expect(await page.locator('header').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBeTruthy();
});
