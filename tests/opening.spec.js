import { test, expect } from '@playwright/test';
const marks=page=>page.locator('#timing');
test('the next opening shows the last picture of the page first, and never an old one',async({page})=>{
 await page.goto('./?timing');await page.locator('#text').fill('山水之間');
 await expect.poll(()=>page.evaluate(async()=>!!await (await caches.open('inkstone-last-page-v1')).match('/ChineseEditor/last-page')),{timeout:15000}).toBe(true);
 await page.reload();await expect(marks(page)).toContainText('writing, as last seen');await expect(page.locator('#text')).toHaveValue('山水之間');
 await page.evaluate(()=>{const pages=JSON.parse(localStorage.getItem('inkstone-pages-v1'));pages.pages[0].data.text='別的文字';localStorage.setItem('inkstone-pages-v1',JSON.stringify(pages));});
 await page.reload();await expect(marks(page)).toContainText('writing');await expect(marks(page)).not.toContainText('as last seen');
});
