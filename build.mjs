import { mkdir, copyFile, cp } from 'node:fs/promises';

const root = new URL('.', import.meta.url);
await mkdir(new URL('public/', root), { recursive: true });
await Promise.all([
  ...['index.html', 'obrigado.html', 'styles.css', 'app.js'].map(file =>
    copyFile(new URL(file, root), new URL(`public/${file}`, root))),
  cp(new URL('assets/', root), new URL('public/assets/', root), { recursive: true }),
]);
console.log('LP Rubi: páginas e assets preparados em public/.');
