#!/usr/bin/env node
// #region kit
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
class Usage extends Error {}
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'out', '.next', '.nuxt', '.svelte-kit', 'coverage', 'vendor', '.venv', 'venv', '__pycache__', '.turbo', '.cache', 'target']);
/** Parse argv. spec maps flag name to 'bool' | 'str' | 'num' | 'list'. */
function parseArgs(argv, spec) {
  const o = { _: [] }; spec = { json: 'bool', help: 'bool', ...spec };
  for (let i = 0; i < argv.length; i++) {
    let a = argv[i]; if (a === '-h') a = '--help'; if (a === '--') { o._.push(...argv.slice(i + 1)); break; }
    if (!a.startsWith('--')) { o._.push(a); continue; }
    const eq = a.indexOf('='), k = a.slice(2, eq < 0 ? undefined : eq), t = spec[k];
    if (!t) throw new Usage(`Unknown option --${k}`);
    if (t === 'bool') { o[k] = true; continue; }
    const v = eq < 0 ? argv[++i] : a.slice(eq + 1); if (v === undefined) throw new Usage(`--${k} needs a value`);
    if (t === 'num') { o[k] = Number(v); if (!Number.isFinite(o[k])) throw new Usage(`--${k} needs a number, got "${v}"`); }
    else if (t === 'list') o[k] = (o[k] || []).concat(v.split(',').map((s) => s.trim()).filter(Boolean)); else o[k] = v;
  }
  return o;
}
/** Read a file as text. "-" or nothing reads stdin. */
/** Read all of standard input. Some shells hand over a pipe that is not ready yet, so wait for it. */
function readStdin() {
  const parts = [], buf = Buffer.alloc(65536); for (;;) { let n; try { n = fs.readSync(0, buf, 0, buf.length, null); } catch (e) { if (e.code === 'EAGAIN') { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20); continue; } if (e.code === 'EOF') break; throw e; } if (!n) break; parts.push(Buffer.from(buf.subarray(0, n))); } return Buffer.concat(parts).toString('utf8').replace(/^\uFEFF/, '');
}
function readText(f) {
  if (!f || f === '-') { if (!f && process.stdin.isTTY) throw new Usage('Give a file, or pipe text in'); return readStdin(); }
  if (!fs.existsSync(f)) throw new Usage(`No such file: ${f}`); return fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '');
}
/** List files under the given paths, skipping vendored and built folders. */
function listFiles(roots, exts, limit = 20000) {
  const out = [], seen = new Set();
  const go = (p, top) => {
    let st; try { st = fs.statSync(p); } catch { if (top) throw new Usage(`No such file or folder: ${p}`); return; }
    if (st.isDirectory()) { const real = fs.realpathSync(p); if (seen.has(real)) return; seen.add(real); let names = []; try { names = fs.readdirSync(p).sort(); } catch (e) { if (top) throw e; } for (const e of names) { if (!SKIP_DIRS.has(e)) go(path.join(p, e)); } } else if (out.length < limit && (top || !exts || exts.some((x) => p.endsWith(x)))) out.push(p);
  };
  for (const r of roots) go(r, true); return out;
}
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
/** Run main(opts) when this file is the program. main returns { text, json, code }. Exit 0 clean, 1 findings, 2 bad usage. */
async function runCli(url, help, spec, main) {
  let self = false; try { self = !!process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(url)); } catch { /* imported */ } if (!self) return;
  process.stdout.on('error', (e) => { if (e.code === 'EPIPE') process.exit(0); });
  try {
    const o = parseArgs(process.argv.slice(2), spec); if (o.help) { console.log(help.trim()); return; }
    const r = (await main(o)) || {}; const s = o.json && r.json !== undefined ? JSON.stringify(r.json, null, 2) : r.text; if (s) console.log(s); process.exitCode = r.code || 0;
  } catch (e) { console.error(e instanceof Usage ? `${e.message}\n\n${help.trim()}` : `Error: ${e.message}`); process.exitCode = 2; }
}
// #endregion kit

export const HELP = `
skill-port: check a skill and copy it to every AI tool you use, in the shape each one expects.

  skill-port check skills/my-skill                      find what would stop it from loading
  skill-port sync skills --to claude,codex,gemini       put the skills where those tools look
  skill-port sync skills --to cursor,copilot --into .   make rules files for tools that use those
  skill-port sync skills --to chatgpt                   make one text file per skill to paste or upload

  --to LIST     claude, codex, gemini, antigravity, cursor, copilot, windsurf, chatgpt, or all
  --into DIR    project folder (default: here)
  --home        install for all your projects (claude, codex, gemini, antigravity)
  --dry         show what would be written
  --force       replace files that skill-port did not write
  --json        machine output
`;
/** Read the small part of YAML that skills use. */
export function front(text) { const m = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text); if (!m) return { data: null, body: text }; const d = {}, L = m[1].split(/\r?\n/), bad = []; const un = (v) => { v = v.trim(); if (/^"(.*)"$/s.test(v)) { try { return JSON.parse(v); } catch { return v.slice(1, -1); } } if (/^'(.*)'$/s.test(v)) return v.slice(1, -1).replace(/''/g, "'"); return v.replace(/\s+#.*$/, ''); }; for (let i = 0; i < L.length; i++) { const k = /^([\w-]+):(?:[ \t]+(.*)|[ \t]*)$/.exec(L[i]); if (!k) { if (L[i].trim() && !/^\s|^#/.test(L[i])) bad.push(i + 2); continue; } let v = k[2] || ''; const sub = []; while (i + 1 < L.length && (/^\s+\S/.test(L[i + 1]) || (!L[i + 1].trim() && /^[>|]/.test(v)))) sub.push(L[++i]); if (/^[>|][+-]?$/.test(v)) d[k[1]] = sub.map((s) => s.trim()).join(v[0] === '|' ? '\n' : ' ').trim(); else if (!v && sub.every((s) => /^\s*-\s/.test(s)) && sub.length) d[k[1]] = sub.map((s) => un(s.replace(/^\s*-\s/, ''))); else if (!v && sub.length) d[k[1]] = Object.fromEntries(sub.map((s) => /^\s*([\w.-]+):\s*(.*)$/.exec(s)).filter(Boolean).map((x) => [x[1], un(x[2])])); else { if (!/^["']/.test(v) && /:\s/.test(v)) bad.push(i + 2 - sub.length); d[k[1]] = un([v, ...sub.map((s) => s.trim())].join(' ')); } } return { data: d, body: text.slice(m[0].length), bad }; }
export function checkSkill(dir) {
  const E = [], W = [], f = path.join(dir, 'SKILL.md'), name = path.basename(path.resolve(dir)); if (!fs.existsSync(f)) { const near = fs.existsSync(dir) && fs.readdirSync(dir).find((x) => /^skill\.md$/i.test(x)); return { name, errors: [near ? `The file is called ${near}. It must be SKILL.md` : 'There is no SKILL.md'], warnings: [] }; } const text = fs.readFileSync(f, 'utf8'), { data: d, body, bad } = front(text); if (!d) return { name, errors: ['SKILL.md must start with a block between two --- lines, holding name and description'], warnings: [] }; for (const l of bad) E.push(`Line ${l} is not valid YAML. Put quotes around text that has a colon in it`);
  if (!d.name) E.push('"name" is missing'); else { if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(d.name) || d.name.length > 64) E.push(`"name" is "${d.name}". Use up to 64 lowercase letters, digits and single hyphens`); if (d.name !== name) E.push(`"name" is "${d.name}" but the folder is "${name}". They must match`); if (/anthropic|claude/.test(d.name)) W.push('Claude apps refuse names with "claude" or "anthropic" in them'); } if (!d.description) E.push('"description" is missing, so no tool will know when to use it'); else { const x = String(d.description), n = [...x].length; if (n > 1024) E.push(`"description" is ${n} characters. The limit is 1024`); if (/<[^>]+>/.test(x)) E.push('"description" has <tags> in it, which Claude apps refuse'); if (n < 40) W.push('"description" is very short. Say what it does and when to use it'); if (!/\b(use (this|it|when|for|after|before|to|while)\b|when |whenever)\b/i.test(x)) W.push('"description" does not say when to use the skill'); } if (d.compatibility && String(d.compatibility).length > 500) E.push('"compatibility" is over 500 characters'); const KNOWN = ['name', 'description', 'license', 'compatibility', 'metadata', 'allowed-tools']; for (const k of Object.keys(d)) if (!KNOWN.includes(k)) W.push(`"${k}" is not part of the shared standard, so some tools ignore it`);
  const lines = body.split('\n').length, tok = Math.ceil(body.length / 4), bytes = Buffer.byteLength(text); if (lines > 500 || tok > 5000) W.push(`The body is ${lines} lines, about ${tok} tokens. Keep it under 500 lines and 5000 tokens, and move the rest to references/`); if (bytes > 24000) W.push('Antigravity cuts a skill off after 24000 bytes'); if (!body.trim()) E.push('There are no instructions under the --- block'); for (const m of body.matchAll(/\]\((?!https?:|#|mailto:)([^)\s]+)\)|`((?:scripts|references|assets)\/[\w./-]+)`/g)) { const p = (m[1] || m[2]).split('#')[0]; if (p && !fs.existsSync(path.join(dir, p))) E.push(`It points to ${p}, which is not there`); } if (/(^|\s|`)(\/Users\/|\/home\/\w|C:\\Users)/m.test(body)) W.push('It has a path from your own computer in it'); if (/\\[\w-]+\.(py|mjs|js|sh)\b/.test(body)) W.push('It uses backslashes in paths, which fail on Mac and Linux'); return { name, data: d, body, errors: [...new Set(E)], warnings: [...new Set(W)], tokens: tok };
}
const DIRS = { claude: '.claude/skills', codex: '.agents/skills', gemini: '.gemini/skills', antigravity: '.agents/skills' }, HOME = { claude: '.claude/skills', codex: '.agents/skills', gemini: '.gemini/skills', antigravity: '.gemini/config/skills' }, ALL = ['claude', 'codex', 'gemini', 'antigravity', 'cursor', 'copilot', 'windsurf', 'chatgpt'], MARK = 'skill-port: made from';
const q = (s) => JSON.stringify(String(s).replace(/\s+/g, ' '));
/** What each tool gets: a list of files to copy or write. */
export function plan(s, dir, to, into, home) {
  const out = [], base = home || into, rel = (f) => path.relative(into, f).split(path.sep).join('/'); if (DIRS[to]) { const dst = path.join(base, (home ? HOME : DIRS)[to], s.name); for (const full of listFiles([dir])) { out.push({ file: path.join(dst, path.relative(dir, full)), from: full }); } return out; } const src = rel(path.resolve(dir)), body = s.body.trim().replace(/(^|[\s`(])((?:scripts|references|assets)\/)/g, `$1${src.startsWith('..') ? path.resolve(dir) : src}/$2`), note = `<!-- ${MARK} ${src}/SKILL.md. Change that file, not this one. -->`;
  if (to === 'cursor') out.push({ file: path.join(into, '.cursor/rules', `${s.name}.mdc`), text: `---\ndescription: ${q(s.data.description)}\nalwaysApply: false\n---\n${note}\n\n${body}\n` }); if (to === 'copilot') out.push({ file: path.join(into, '.github/prompts', `${s.name}.prompt.md`), text: `---\ndescription: ${q(s.data.description)}\n---\n${note}\n\n${body}\n` }); if (to === 'windsurf') out.push({ file: path.join(into, '.windsurf/rules', `${s.name}.md`), text: `---\ntrigger: model_decision\ndescription: ${q(s.data.description)}\n---\n${note}\n\n${body}\n` });
  if (to === 'chatgpt') { const ref = listFiles([dir]).filter((f) => /\.md$/.test(f) && !/SKILL\.md$|README\.md$/.test(f)); out.push({ file: path.join(into, 'chatgpt', `${s.name}.md`), text: `${note}\n\n# ${s.name}\n\nWhen to use: ${s.data.description}\n\n${s.body.trim()}\n${ref.map((f) => `\n\n---\n\n# File: ${path.relative(dir, f)}\n\n${fs.readFileSync(f, 'utf8').trim()}\n`).join('')}` }); for (const full of listFiles([dir])) { if (/[/\\]scripts[/\\]/.test(full)) out.push({ file: path.join(into, 'chatgpt/scripts', path.basename(full)), from: full }); } } return out;
}
await runCli(import.meta.url, HELP, { to: 'str', into: 'str', home: 'bool', dry: 'bool', force: 'bool' }, (o) => {
  const [cmd, src] = o._; if (!['check', 'sync'].includes(cmd) || !src) throw new Usage('Use: skill-port check DIR, or skill-port sync DIR --to LIST'); if (!fs.existsSync(src)) throw new Usage(`Not found: ${src}`); const dirs = fs.existsSync(path.join(src, 'SKILL.md')) ? [src] : fs.readdirSync(src, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.')).map((d) => path.join(src, d.name)).filter((d) => cmd === 'check' || fs.existsSync(path.join(d, 'SKILL.md'))); if (!dirs.length) throw new Usage('No skills there'); const S = dirs.map((d) => ({ dir: d, ...checkSkill(d) })), bad = S.filter((s) => s.errors.length), T = [];
  if (cmd === 'check') { for (const s of S) { T.push(`${s.errors.length ? 'FAIL' : 'ok  '} ${s.name}${s.tokens ? `  about ${s.tokens} tokens` : ''}`, ...s.errors.map((e) => `       error: ${e}`), ...s.warnings.map((e) => `       note: ${e}`)); } T.push(`${S.length - bad.length} of ${plural(S.length, 'skill')} will load.`); return { text: T.join('\n'), json: S.map(({ body, ...s }) => s), code: bad.length ? 1 : 0 }; }
  if (!o.to) throw new Usage(`Say where to, with --to. Choose from ${ALL.join(', ')}`); const to = o.to === 'all' ? ALL.filter((t) => !o.home || HOME[t]) : o.to.split(',').map((x) => x.trim()); for (const t of to) { if (!ALL.includes(t)) throw new Usage(`"${t}" is not a tool it knows. Choose from ${ALL.join(', ')}`); if (o.home && !HOME[t]) throw new Usage(`--home does not work for ${t}`); } if (bad.length) return { text: ['Fix these first, or no tool will load them:', ...bad.flatMap((s) => s.errors.map((e) => `  ${s.name}: ${e}`))].join('\n'), json: bad, code: 1 };
  const into = path.resolve(o.into || '.'), home = o.home ? process.env.HOME || process.env.USERPROFILE : null, done = new Map(), kept = []; for (const t of to) { let n = 0; for (const s of S) for (const f of plan(s, s.dir, t, into, home)) { if (path.resolve(f.file) === path.resolve(f.from || '')) continue; const want = f.from ? fs.readFileSync(f.from) : Buffer.from(f.text); if (fs.existsSync(f.file)) { const now = fs.readFileSync(f.file); if (now.equals(want)) { n++; continue; } if (!o.force && !(f.text && now.includes(MARK))) { kept.push(f.file); continue; } } n++; if (!o.dry) { fs.mkdirSync(path.dirname(f.file), { recursive: true }); fs.writeFileSync(f.file, want); if (f.from) fs.chmodSync(f.file, fs.statSync(f.from).mode); } } done.set(t, n); } for (const [t, n] of done) T.push(`${t.padEnd(12)} ${plural(S.length, 'skill')}, ${plural(n, 'file')}${o.dry ? ' (not written)' : ''}`); if (kept.length) T.push(`Left alone, because they are there and differ. Use --force to replace them:`, ...kept.slice(0, 10).map((f) => `  ${path.relative(into, f)}`)); if (to.includes('chatgpt') && !o.dry) T.push('ChatGPT cannot read your folders. Upload the files in chatgpt/ to a project or a custom GPT.'); return { text: T.join('\n'), json: { written: Object.fromEntries(done), kept }, code: kept.length ? 1 : 0 };
});
