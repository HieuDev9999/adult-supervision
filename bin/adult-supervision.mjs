#!/usr/bin/env node
/** Runs any tool by name: adult-supervision log-distill build.log */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { TOOLS, GROUPS } from '../tools/catalog.mjs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const [name, ...args] = process.argv.slice(2);
const tool = TOOLS.find((t) => t.name === name);

if (tool) {
  const r = spawnSync(process.execPath, [path.join(root, 'skills', name, 'scripts', `${name}.mjs`), ...args], { stdio: 'inherit' });
  process.exit(r.status ?? 1);
}
if (name && !/^(-h|--help|help|list)$/.test(name)) {
  const near = TOOLS.filter((t) => t.name.split('-').some((p) => name.includes(p)));
  console.error(`There is no tool called "${name}".${near.length ? ` Did you mean ${near.map((t) => t.name).join(' or ')}?` : ''} Run it with no name to see all of them.`);
  process.exit(2);
}
const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
console.log(`adult-supervision ${version}\n\nUse: adult-supervision <tool> [options]   (add --help to any tool)`);
for (const [k, g] of Object.entries(GROUPS)) {
  console.log(`\n${g}`);
  for (const t of TOOLS.filter((x) => x.group === k)) console.log(`  ${t.name.padEnd(18)}${t.hook}`);
}
