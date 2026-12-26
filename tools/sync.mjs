// Copies the shared blocks of tools/kit.mjs into every script that has a matching region.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), kit = fs.readFileSync(path.join(root, 'tools/kit.mjs'), 'utf8'), check = process.argv.includes('--check');
const blocks = Object.fromEntries([...kit.matchAll(/\/\/ #region (\w+)\n([\s\S]*?)\/\/ #endregion \1/g)].map((m) => [m[1], m[0]])); let bad = 0;
for (const s of fs.readdirSync(path.join(root, 'skills'))) { const f = path.join(root, 'skills', s, 'scripts', s + '.mjs'); if (!fs.existsSync(f)) continue; const a = fs.readFileSync(f, 'utf8'); const b = a.replace(/\/\/ #region (\w+)\n[\s\S]*?\/\/ #endregion \1/g, (m, n) => blocks[n] ?? m); if (a !== b) { bad++; if (check) console.error('out of date: ' + s); else fs.writeFileSync(f, b); } }
console.log(check ? (bad ? `${bad} out of date` : 'all in sync') : `${bad} updated`); if (check && bad) process.exit(1);
