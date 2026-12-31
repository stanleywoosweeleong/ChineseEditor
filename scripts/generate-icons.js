import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium',args:['--no-sandbox']});
const page = await browser.newPage();
const svg = readFileSync('app/public/icons/inkstone.svg','utf8');
for(const [name,size] of [['icon-192',192],['icon-512',512],['maskable-512',512],['apple-touch-icon',180],['favicon-32',32]]){
 await page.setViewportSize({width:size,height:size});
 // Maskable icons use a full-bleed background; the mark sits within the safe circle.
 const source=name.startsWith('maskable')?svg.replace('rx="104"','rx="0"'):svg;
 await page.setContent(`<style>html,body{margin:0;background:#394d3b}svg{width:100vw;height:100vh;display:block}</style>${source}`);
 await page.screenshot({path:`app/public/icons/${name}.png`});
}
await browser.close();
