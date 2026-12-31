import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const base = '/ChineseEditor/';
function files(dir){return readdirSync(dir,{withFileTypes:true}).flatMap(f=>f.isDirectory()?files(`${dir}/${f.name}`):[`${dir}/${f.name}`]);}
const entries=files('dist').filter(p=>!p.endsWith('/sw.js')).sort();
const hash=createHash('sha256');for(const file of entries)hash.update(file).update(readFileSync(file));
const template=readFileSync('scripts/service-worker.template.js','utf8');
hash.update(template);
const version=hash.digest('hex').slice(0,16);
writeFileSync('dist/sw.js',template.replace('__CACHE_NAME__',JSON.stringify(`inkstone-chinese-editor-v1-${version}`)).replace('__PRECACHE__',JSON.stringify(entries.map(p=>base+p.slice(5)))));
console.log(`Service worker ${version}: ${entries.length} offline resources`);
