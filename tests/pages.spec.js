import {test,expect} from '@playwright/test';
test('multiple pages retain text and their own formatting after switching and reopening',async({page})=>{
 await page.goto('./');await page.locator('#pages-button').click();await page.locator('#title').fill('第一頁');await page.locator('#close-pages').click();await page.locator('#text').fill('第一頁的內容');
 await page.locator('#settings').click();await page.locator('#direction:not([data-now=horizontal])').dispatchEvent('click');await page.locator('[data-size=Letter]').click();await page.locator('#close-settings').click();
 await page.locator('#reset').click();await expect(page.locator('#text')).toHaveValue('');await page.locator('#pages-button').click();await page.locator('#title').fill('第二頁');await page.locator('#close-pages').click();await page.locator('#text').fill('第二頁的內容');
 await page.locator('#settings').click();await page.locator('#direction:not([data-now=vertical])').dispatchEvent('click');await page.locator('[data-size=A4]').click();await page.locator('#close-settings').click();
 await page.locator('#pages-button').click();await expect(page.locator('.open-page')).toHaveCount(2);await page.locator('.open-page').filter({hasText:'第一頁'}).click();await expect(page.locator('#text')).toHaveValue('第一頁的內容');
 await page.locator('#settings').click();await expect(page.locator('#direction')).toHaveAttribute('data-now','horizontal');await expect(page.locator('[data-size=Letter]')).toHaveAttribute('aria-pressed','true');await page.locator('#close-settings').click();
 await page.reload();await expect(page.locator('#text')).toHaveValue('第一頁的內容');await page.locator('#pages-button').click();await page.locator('.open-page').filter({hasText:'第二頁'}).click();await expect(page.locator('#text')).toHaveValue('第二頁的內容');
 await page.locator('#export').click();await expect(page.locator('#download')).toBeEnabled();await expect(page.locator('#export-details')).toContainText('A4');await page.locator('#close-dialog').click();
 await page.locator('#pages-button').click();page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'刪除「第一頁」',exact:true}).click();await expect(page.locator('.open-page')).toHaveCount(1);await page.locator('#close-pages').click();await page.reload();await expect(page.locator('#text')).toHaveValue('第二頁的內容');
});
test('legacy draft becomes a retained first page and storage errors never clear writing',async({page})=>{
 await page.addInitScript(()=>{if(!localStorage.getItem('inkstone-draft'))localStorage.setItem('inkstone-draft',JSON.stringify({title:'原有草稿',text:'必須保留'}));});
 await page.goto('./');await page.locator('#reset').click();await page.locator('#pages-button').click();await page.locator('.open-page').filter({hasText:'原有草稿'}).click();await expect(page.locator('#text')).toHaveValue('必須保留');
 await page.evaluate(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='inkstone-pages-v1')throw new DOMException('Quota exceeded','QuotaExceededError');return original.call(this,key,value);};});
 await page.locator('#text').fill('尚未儲存也不能遺失');await page.locator('#reset').click();await expect(page.locator('#text')).toHaveValue('尚未儲存也不能遺失');await expect(page.locator('#toast')).toContainText('無法儲存');
});
for(const width of [390,1440])test(`the whole page shows at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:844});await page.goto('./');await expect.poll(async()=>(await page.locator('.sheet').boundingBox()).height).toBeGreaterThan(480);const box=await page.locator('.sheet').boundingBox(),area=await page.locator('.workspace').boundingBox();expect(box.y).toBeGreaterThanOrEqual(area.y);expect(box.y+box.height).toBeLessThanOrEqual(area.y+area.height);expect(box.width).toBeLessThanOrEqual(width);
 await page.screenshot({path:`test-results/screens/full-editor-${width}.png`});await page.setViewportSize({width,height:420});await expect(page.locator('.aligning')).toBeInViewport({ratio:1});
});
