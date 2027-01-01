import { cpSync, rmSync, writeFileSync } from 'node:fs';
// Only the generated asset directory is replaced; app source stays in app/.
for (const path of ['assets', 'masters']) rmSync(path, { recursive: true, force: true });
cpSync('dist/assets', 'assets', { recursive: true });
cpSync('dist/masters', 'masters', { recursive: true });
cpSync('dist/index.html', 'index.html');
cpSync('dist/licenses', 'licenses', { recursive: true });
for(const path of ['icons','manifest.webmanifest','sw.js']) cpSync(`dist/${path}`,path,{recursive:true});
writeFileSync('.nojekyll', '');
