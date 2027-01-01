import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { readTable, toTraditional } from '../app/traditional.js';
const using=readTable(fs.readFileSync('app/public/traditional/'+fs.readdirSync('app/public/traditional')[0],'utf8')),T=(text,options)=>toTraditional(text,{using,...options});
test('Simplified becomes Traditional by phrase, one character to one',()=>{
 for(const [from,to] of [['妈妈我爱你','媽媽我愛你'],['头发','頭髮'],['发现','發現'],['以后','以後'],['皇后','皇后'],['一只鸟只有干净的干部','一隻鳥只有乾淨的幹部'],['面条见面','麵條見面'],['群众为什么','群眾為什麼'],['范先生姓余','范先生姓余']]){expect(T(from)).toBe(to);expect(to.length).toBe(from.length);}
});
test('Traditional writing is never changed, and a word being composed waits',()=>{
 for(const text of ['鄰里之間，皇后與太后在宮裡。','千里之外\n這裡是後山','台灣的麵條，乾坤干戈'])expect(T(text)).toBe(text);
 expect(T('我们爱',{busy:[2,3]})).toBe('我們爱');expect(T('以后',{kept:[1]})).toBe('以后');
});
test('the text itself stays as typed',async({page})=>{
 await page.goto('./');await page.locator('#settings').click();await page.locator('[data-font^=master-]').first().click();await page.locator('#close-settings').click();
 await page.locator('#text').fill('妈妈我爱你');await expect(page.locator('#text')).toHaveValue('妈妈我爱你');
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('inkstone-pages-v1')).pages[0].data.text)).toBe('妈妈我爱你');
});
