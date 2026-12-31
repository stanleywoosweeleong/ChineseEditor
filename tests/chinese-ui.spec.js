import {test,expect} from '@playwright/test';
test('Traditional Chinese screens and accessible contrast on mobile',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('./');
 await expect(page.locator('html')).toHaveAttribute('lang','zh-Hant');await expect(page.locator('#title')).toHaveValue('靜好的午後');await expect(page.locator('.brand')).toHaveText('墨墨石');
 async function noEnglish(){const text=await page.locator('body').innerText();expect(text.replaceAll('A4','')).not.toMatch(/[A-Za-z]{2,}/);}
 await noEnglish();
 for(const selector of ['.panel-heading','#count','#reset']){
  const ratio=await page.locator(selector).evaluate(el=>{
   const rgb=getComputedStyle(el).color.match(/[\d.]+/g).slice(0,3).map(Number);
   const luminance=c=>c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
   return (luminance([250,249,245])+.05)/(luminance(rgb)+.05);
  });expect(ratio).toBeGreaterThanOrEqual(4.5);
 }
 await page.screenshot({path:'/workspace/ChineseEditor/chinese-mobile.png',fullPage:true});
 await page.locator('#settings').click();await noEnglish();await page.screenshot({path:'/workspace/ChineseEditor/chinese-settings.png'});
 await page.locator('#close-settings').click();await page.locator('#view-toggle').click();await noEnglish();
 await page.locator('#export').click();await expect(page.locator('#download')).toBeEnabled();await noEnglish();
});
test('legacy default title translates without changing custom writing or titles',async({page})=>{
 await page.addInitScript(()=>{if(!localStorage.getItem('inkstone-draft'))localStorage.setItem('inkstone-draft',JSON.stringify({title:'A quiet afternoon',text:'My own writing 我的文字'}));});
 await page.goto('./');await expect(page.locator('#title')).toHaveValue('靜好的午後');await expect(page.locator('#text')).toHaveValue('My own writing 我的文字');
 await page.locator('#title').fill('My custom title');await page.reload();await expect(page.locator('#title')).toHaveValue('My custom title');
});
