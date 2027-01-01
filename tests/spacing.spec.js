import { test, expect } from '@playwright/test';
import fs from 'node:fs';
async function recordDrawing(page) {
 await page.addInitScript(()=>{
  window.inkCalls=[];
  const original=CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText=function(text,x,y,...rest){
   window.inkCalls.push({preview:this.canvas.id==='page',text,x,y,font:this.font,tracking:this.letterSpacing});
   return original.call(this,text,x,y,...rest);
  };
 });
}
async function tracking(page,value){await page.locator('#characterSpacing').fill(String(value));await page.locator('#characterSpacing').dispatchEvent('input');}
test('custom font natural shaping and adjusted spacing match preview and PNG',async({page})=>{
 await recordDrawing(page);await page.goto('./');await page.locator('#text').fill('AVATAR café');await page.locator('#settings').click();
 await page.locator('#direction:not([data-now=horizontal])').dispatchEvent('click');
 const dir='node_modules/@fontsource/noto-serif-sc/files/';const font=fs.readdirSync(dir).find(f=>f.includes('-latin-400-normal.woff2'));
 await page.locator('#font-file').setInputFiles(dir+font);await expect(page.locator('#text')).toHaveCSS('font-family',/custom-/);
 await expect(page.locator('#characterSpacing')).toHaveValue('0');
 await expect.poll(()=>page.evaluate(()=>window.inkCalls.filter(c=>c.preview&&c.font.includes('custom-')&&c.text==='AVATAR café'&&c.tracking==='0px').length)).toBeGreaterThan(0);
 await tracking(page,0.2);
 await expect.poll(()=>page.evaluate(()=>window.inkCalls.filter(c=>c.preview&&c.text==='AVATAR café'&&c.tracking==='6.4px').length)).toBeGreaterThan(0);
 const preview=await page.evaluate(()=>window.inkCalls.filter(c=>c.preview&&c.text==='AVATAR café'&&c.tracking==='6.4px').at(-1));
 await page.locator('#close-settings').click();await page.locator('#export').click();await expect(page.locator('#download')).toBeEnabled();
 const exported=await page.evaluate(()=>window.inkCalls.filter(c=>!c.preview&&c.text==='AVATAR café').at(-1));
 expect({...exported,preview:true}).toEqual(preview);
 await page.locator('#close-dialog').click();await page.reload();await page.locator('#settings').click();await expect(page.locator('#characterSpacing')).toHaveValue('0.2');await expect(page.locator('#text')).toHaveCSS('font-family',/custom-/);
 await page.locator('#reset-tracking').click();await expect(page.locator('#characterSpacing')).toHaveValue('0');
});
test('vertical tracking is independent of column spacing and horizontal tracking',async({page})=>{
 await recordDrawing(page);await page.goto('./');await page.locator('#text').fill('天地\n山水');await page.locator('#settings').click();
 await tracking(page,0.3);
 await expect.poll(()=>page.evaluate(()=>{const calls=window.inkCalls.filter(c=>c.preview);const i=calls.findLastIndex(c=>c.text==='天');return i>=0&&calls[i+1]?.text==='地'?calls[i+1].y-calls[i].y:0;})).toBeCloseTo(41.6,5);
 const columnBefore=await page.evaluate(()=>{const calls=window.inkCalls.filter(c=>c.preview);return calls.findLast(c=>c.text==='天').x-calls.findLast(c=>c.text==='山').x;});
 expect(columnBefore).toBeCloseTo(57.6,5);
 await page.locator('#direction:not([data-now=horizontal])').dispatchEvent('click');await expect(page.locator('#characterSpacing')).toHaveValue('0');await tracking(page,0.1);await page.locator('#direction:not([data-now=vertical])').dispatchEvent('click');await expect(page.locator('#characterSpacing')).toHaveValue('0.3');
 await page.locator('#close-settings').click();await page.reload();await page.locator('#settings').click();await expect(page.locator('#characterSpacing')).toHaveValue('0.3');
 await page.locator('#reset-tracking').click();await expect(page.locator('#characterSpacing')).toHaveValue('0');
});
test('legacy drafts keep previous vertical spacing',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('inkstone-draft',JSON.stringify({text:'舊稿',orientation:'vertical'})));
 await page.goto('./');await page.locator('#settings').click();await expect(page.locator('#characterSpacing')).toHaveValue('0.28');
});
