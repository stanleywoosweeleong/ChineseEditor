import { cpSync, rmSync, writeFileSync } from 'node:fs';
// Only the generated asset directory is replaced; app source stays in app/.
rmSync('assets', { recursive: true, force: true });
cpSync('dist/assets', 'assets', { recursive: true });
cpSync('dist/index.html', 'index.html');
writeFileSync('.nojekyll', '');
