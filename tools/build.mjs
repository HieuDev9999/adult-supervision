#!/usr/bin/env node
/** Writes skills/<name>/SKILL.md, skills/<name>/README.md, .claude-plugin/marketplace.json and the table in README.md. "--check" only compares. */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { TOOLS, GROUPS, REPO } from './catalog.mjs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const check = process.argv.includes('--check');
const script = (n) => path.join(root, 'skills', n, 'scripts', `${n}.mjs`);

/** Run one example the way a reader would, in examples/<name>. */
export function run(tool, line) {
  const cwd = path.join(root, 'examples', tool.name);
  const r = spawnSync('sh', ['-c', line.replace(new RegExp(`^${tool.name}`), `"$NODE" "$TOOL"`)], { cwd, encoding: 'utf8', env: { ...process.env, NODE: process.execPath, TOOL: script(tool.name), LC_ALL: 'C' } });
  return { code: r.status, out: (r.stdout + r.stderr).split(root + path.sep).join('').trimEnd() };
}

const cut = (s, max = 34) => { const L = s.split('\n'); return L.length <= max ? s : [...L.slice(0, max - 2), `... ${L.length - max + 2} more lines`].join('\n'); };

function skill(t) {
  const cmd = `node scripts/${t.name}.mjs`;
  const fill = (s) => s.replaceAll('{cmd}', cmd);
  return `---
name: ${t.name}
description: ${JSON.stringify(t.use)}
license: MIT
compatibility: ${t.compat || 'Needs Node.js 18 or newer'}
---

# ${t.name}

\`scripts/${t.name}.mjs\` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. \`--help\` lists every option, and \`--json\` gives output for scripts.

## Steps

${t.steps.map((s, i) => `${i + 1}. ${fill(s)}`).join('\n')}

## Reading the result

${fill(t.read)}

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.${t.name === 'log-distill' ? ' With `--`, the exit code is the one of the command it ran.' : ''}

## Saving tokens

${t.save.map((s) => `- ${fill(s)}`).join('\n')}
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

${t.limits}
`;
}

function readme(t) {
  const shots = t.ex.map((line) => `\`\`\`console\n$ ${line}\n${cut(run(t, line).out)}\n\`\`\``).join('\n\n');
  return `# ${t.name}

**${t.hook}**

${t.use.split(/ Use (?=when|after|before|for|to|when|whenever)/)[0]}

${shots}

That is real output. The files are in [\`examples/${t.name}\`](../../examples/${t.name}).

## Try it

\`\`\`sh
npx github:${REPO} ${t.name} --help
\`\`\`

Or copy \`scripts/${t.name}.mjs\` anywhere. It is one file and needs nothing but Node.js 18${/ffmpeg/.test(t.compat || '') ? ', plus ffmpeg for video' : ''}.

## Give it to your agent

\`\`\`sh
npx skills add ${REPO} --skill ${t.name}
\`\`\`

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

${t.limits}

Part of [adult-supervision](../../README.md). MIT license.
`;
}

function market() {
  const plug = (name, description, list) => ({ name, description, source: './', strict: false, skills: list.map((t) => `./skills/${t.name}`) });
  return `${JSON.stringify({
    name: 'adult-supervision',
    owner: { name: 'HieuDev9999' },
    metadata: { description: 'Thirty small tools that catch what AI models get wrong', version: '1.0.0' },
    plugins: [plug('everything', 'All 30 tools', TOOLS), ...Object.entries(GROUPS).map(([k, g]) => plug(`just-${k}`, `${g}: ${TOOLS.filter((t) => t.group === k).map((t) => t.name).join(', ')}`, TOOLS.filter((t) => t.group === k)))],
  }, null, 2)}\n`;
}

const table = () => Object.entries(GROUPS).map(([k, g]) => `### ${g}\n\n| Tool | |\n| --- | --- |\n${TOOLS.filter((t) => t.group === k).map((t) => `| [**${t.name}**](skills/${t.name}) | ${t.hook} |`).join('\n')}`).join('\n\n');

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let changed = 0;
  const put = (f, text) => { const full = path.join(root, f); const old = fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : ''; if (old === text) return; changed++; if (check) console.log(`out of date: ${f}`); else { fs.mkdirSync(path.dirname(full), { recursive: true }); fs.writeFileSync(full, text); } };
  for (const t of TOOLS) { put(`skills/${t.name}/SKILL.md`, skill(t)); put(`skills/${t.name}/README.md`, readme(t)); }
  put('.claude-plugin/marketplace.json', market());
  const main = fs.existsSync(path.join(root, 'README.md')) ? fs.readFileSync(path.join(root, 'README.md'), 'utf8') : '';
  if (main) put('README.md', main.replace(/(<!-- tools -->)[\s\S]*?(<!-- \/tools -->)/, (m, a, b) => `${a}\n\n${table()}\n\n${b}`));
  console.log(check ? `${changed} out of date` : `${changed} written`);
  process.exit(check && changed ? 1 : 0);
}
