// Fails the build if anything from the local admin leaked into the production output.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const DIST = path.resolve(import.meta.dirname, '../dist');
const FORBIDDEN = [/\/__admin\//, /__ADMIN_API__/, /recipe-admin/i, /admin\/vite\.config/];
const bad = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) {
      if (/^admin$/i.test(name)) bad.push(`${path.relative(DIST, p)}/ (admin directory)`);
      walk(p);
    } else if (/\.(html|js|css|json|txt|xml)$/.test(name)) {
      const s = readFileSync(p, 'utf8');
      for (const re of FORBIDDEN) if (re.test(s)) bad.push(`${path.relative(DIST, p)} matches ${re}`);
    }
  }
};
walk(DIST);
if (bad.length) {
  console.error('✖ Admin code found in dist/:\n  ' + bad.join('\n  '));
  process.exit(1);
}
console.log('✔ dist/ contains no admin code');
