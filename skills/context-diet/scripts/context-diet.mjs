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
import os from 'node:os';

export const HELP = `
context-diet: weigh everything your agent reads before you type a word, and say what to cut.

  context-diet .                    weigh instruction files, rules, skills and saved tool lists for this project
  context-diet . --price 5          also show the cost, at 5 dollars per million input tokens
  context-diet . --turns 40         messages in a typical session (default 30)

  --home       include the files in your home folder too
  --json       machine output

Reads CLAUDE.md, AGENTS.md, GEMINI.md, .cursorrules, .cursor/rules, copilot instructions, @imports, and the skill
folders of Claude Code, Codex, Gemini CLI and Antigravity. Token counts are estimates.
`;
/** Estimate tokens. Words, numbers and symbols are counted in the way common tokenizers split them. */
export function tokens(s) { let n = 0; for (const m of s.matchAll(/[A-Za-z]+|\d+|[^\sA-Za-z\d]|\n+| {2,}/g)) { const t = m[0], c = t.charCodeAt(0); if (c > 0x2e7f) n += 1; else if (/[A-Za-z]/.test(t)) n += t.length <= 7 ? 1 : Math.ceil(t.length / 5.5); else if (/\d/.test(t)) n += Math.ceil(t.length / 3); else n += c > 127 ? 0.7 : 0.85; } return Math.ceil(n); }
const ALWAYS = ['CLAUDE.md', 'CLAUDE.local.md', '.claude/CLAUDE.md', 'AGENTS.md', 'AGENTS.override.md', 'GEMINI.md', '.cursorrules', '.windsurfrules', '.github/copilot-instructions.md'], SKILLS = ['.claude/skills', '.agents/skills', '.agent/skills', '.gemini/skills', '.codex/skills', '.cursor/skills'], HOME = ['.claude/CLAUDE.md', '.codex/AGENTS.md', '.gemini/GEMINI.md'], HSK = ['.claude/skills', '.agents/skills', '.gemini/skills', '.codex/skills', '.gemini/config/skills'];
/** Which tools load a file or folder by themselves. */
export const readers = (f) => {
  const p = f.replace(/^~\//, '');
  if (/^(\.claude\/)?CLAUDE(\.local)?\.md$|^\.claude\//.test(p)) return ['Claude Code'];
  if (/^\.gemini\/|^GEMINI\.md$/.test(p)) return ['Gemini CLI'];
  if (/^\.codex\//.test(p)) return ['Codex'];
  if (/^AGENTS(\.override)?\.md$/.test(p)) return ['Codex', 'Cursor', 'Copilot'];
  if (/^\.agents?\/skills/.test(p)) return ['Codex', 'Gemini CLI', 'Antigravity'];
  if (/^\.cursor/.test(p)) return ['Cursor'];
  if (/^\.windsurf/.test(p)) return ['Windsurf'];
  return /^\.github\//.test(p) ? ['Copilot'] : [];
};
const front = (t) => { const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(t); if (!m) return {}; const o = {}; let k = null; for (const l of m[1].split(/\r?\n/)) { const a = /^([\w-]+):\s*(.*)$/.exec(l); if (a) { k = a[1]; o[k] = /^[>|][-+]?$/.test(a[2]) ? '' : a[2].replace(/^(['"])(.*)\1$/, '$2'); } else if (k && /^\s+/.test(l)) o[k] = `${o[k]} ${l.trim()}`.trim(); } return o; };
const words = (s) => new Set(s.toLowerCase().match(/[a-z]{4,}/g) || []), jac = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n / (a.size + b.size - n || 1); };
const VAGUE = /\b(write (clean|good|readable|high[- ]quality|maintainable) code|follow best practices|be (concise|careful|helpful|thorough)|you are an? (expert|senior|world[- ]class)|think step by step|use meaningful (variable )?names|keep (it|things) simple|ensure (high )?quality|don'?t make mistakes)\b/i;
/** Look for text that costs tokens on every turn without telling the model anything it needs. */
export function trim(file, text) {
  const out = [], L = text.split('\n'), say = (line, tok, msg) => out.push({ file, line, tokens: tok, msg }); let i = 0;
  while (i < L.length) { const f = /^\s*(```|~~~)(\w*)/.exec(L[i]); if (f) { let j = i + 1; while (j < L.length && !L[j].trimStart().startsWith(f[1])) j++; const b = L.slice(i, j + 1).join('\n'), t = tokens(b); if (/[├└│]/.test(b) || (b.match(/^\s*[\w.-]+\/\s*(#.*)?$/gm) || []).length > 4) { if (t > 60) say(i + 1, t, 'A drawing of the folder tree. The agent can list files itself, and the drawing goes stale.'); } else if (t > 350) say(i + 1, t, `A ${j - i}-line code sample. Point at a real file in the repo instead.`); i = j + 1; continue; } i++; }
  L.forEach((l, k) => { if (VAGUE.test(l)) say(k + 1, tokens(l), `"${l.trim().slice(0, 70)}" says nothing a strong model does not already do.`); }); const seen = []; L.forEach((l, k) => { const t = l.trim().replace(/^[-*\d.\s]+/, ''); if (t.length < 30) return; const w = words(t); if (w.size < 4) return; const d = (t.match(/\d+/g) || []).join(); for (const [p, q, e] of seen) if (e === d && jac(w, q) > 0.75) { say(k + 1, tokens(l), `Says the same as line ${p}.`); return; } seen.push([k + 1, w, d]); }); const ch = L.findIndex((l) => /^#+\s*(change ?log|history|release notes|table of contents)/i.test(l)); if (ch >= 0) { let e = ch + 1; while (e < L.length && !/^#{1,2}\s/.test(L[e])) e++; say(ch + 1, tokens(L.slice(ch, e).join('\n')), 'History the agent does not need. Git already has it.'); } return out;
}
export function weigh(root, { home = null } = {}) {
  const items = [], cuts = [], seen = new Set(), rel = (f) => (home && f.startsWith(home + path.sep) ? '~' + f.slice(home.length) : path.relative(root, f) || f);
  const add = (f, kind, depth = 0, by = null) => { if (!fs.existsSync(f) || !fs.statSync(f).isFile()) return; const real = fs.realpathSync(f); if (seen.has(real)) return; seen.add(real); const t = readText(f); const who = by || readers(rel(f)); items.push({ file: rel(f), kind, tokens: tokens(t), readers: who }); cuts.push(...trim(rel(f), t)); if (depth < 5 && /CLAUDE|GEMINI|AGENTS/.test(path.basename(f)) | depth) for (const m of t.replace(/```[\s\S]*?```|`[^`\n]*`/g, '').matchAll(/(?:^|\s)@((?:~\/|\.{0,2}\/)?[\w./-]+\.\w+)/g)) add(m[1].startsWith('~/') ? path.join(os.homedir(), m[1].slice(2)) : path.resolve(path.dirname(f), m[1]), 'imported', depth + 1, who); };
  for (const f of ALWAYS) add(path.join(root, f), 'always'); const rules = path.join(root, '.cursor/rules'); if (fs.existsSync(rules)) for (const f of listFiles([rules], ['.mdc', '.md'])) { const always = /alwaysApply:\s*true/.test(readText(f)); if (always) add(f, 'always'); } if (home) for (const f of HOME) add(path.join(home, f), 'always');
  const skills = [], sk = (d) => { if (!fs.existsSync(d)) return; for (const e of fs.readdirSync(d)) { const f = path.join(d, e, 'SKILL.md'); if (!fs.existsSync(f)) continue; const real = fs.realpathSync(f); if (seen.has(real)) continue; seen.add(real); const t = readText(f), m = front(t), desc = m.description || ''; skills.push({ name: m.name || e, file: rel(f), listed: tokens(`${m.name || e}: ${desc}`), body: tokens(t.replace(/^---[\s\S]*?\n---/, '')), w: words(desc), desc }); } }; for (const d of SKILLS) sk(path.join(root, d)); if (home) for (const d of HSK) sk(path.join(home, d)); const sets = new Map(); for (const s of skills) { const d = path.dirname(path.dirname(s.file)); sets.set(d, [...(sets.get(d) || []), s]); } for (const [d, S] of sets) items.push({ file: `${d}: ${plural(S.length, 'skill description')}`, kind: 'always', tokens: S.reduce((s, x) => s + x.listed, 0), readers: readers(`${d}/`) });
  for (const s of skills) { if (s.listed > 180) cuts.push({ file: s.file, line: 1, tokens: s.listed - 90, msg: `The description of "${s.name}" is long, and it loads in every session. Keep what triggers it.` }); if (s.body > 5000) cuts.push({ file: s.file, line: 1, tokens: 0, msg: `"${s.name}" is ${s.body} tokens when used. Move reference material to files it opens only when needed.` }); } for (let i = 0; i < skills.length; i++) for (let j = i + 1; j < skills.length; j++) if (skills[i].w.size > 5 && jac(skills[i].w, skills[j].w) > 0.6) cuts.push({ file: skills[j].file, line: 1, tokens: skills[j].listed, msg: `"${skills[j].name}" and "${skills[i].name}" describe the same job, so the agent has to guess.` });
  for (const n of ['.mcp.json', '.cursor/mcp.json', '.gemini/settings.json', '.vscode/mcp.json']) { const f = path.join(root, n); if (!fs.existsSync(f)) continue; try { const j = JSON.parse(readText(f)), s = Object.keys(j.mcpServers || j.servers || {}); if (s.length) items.push({ file: `${n}: ${s.join(', ')}`, kind: 'tools', tokens: null }); } catch { /* not JSON */ } }
  const per = {}; for (const x of items) for (const t of x.readers || []) per[t] = (per[t] || 0) + (x.tokens || 0); const total = Math.max(0, ...Object.values(per)); return { total, perTool: per, items: items.sort((a, b) => (b.tokens || 0) - (a.tokens || 0)), cuts: cuts.sort((a, b) => b.tokens - a.tokens), save: cuts.reduce((s, c) => s + c.tokens, 0) };
}
await runCli(import.meta.url, HELP, { price: 'num', turns: 'num', home: 'bool' }, (o) => {
  const root = path.resolve(o._[0] || '.'); if (!fs.existsSync(root)) throw new Usage(`No such folder: ${root}`); const r = weigh(root, { home: o.home ? os.homedir() : null }), turns = o.turns ?? 30, T = [];
  if (!r.items.length) return { text: 'No instruction files or skills found here.', json: r }; for (const x of r.items) T.push(`${x.tokens === null ? '     ?' : String(x.tokens).padStart(6)}  ${x.file}${x.kind === 'imported' ? '  (imported)' : ''}`); T.push('', ...Object.entries(r.perTool).sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t} reads about ${n} tokens before your first word: ${(n * turns).toLocaleString('en-US')} over ${turns} turns, before caching.`)); if (o.price) T.push(`At $${o.price} per million, the largest is $${((r.total * turns * o.price) / 1e6).toFixed(2)} a session uncached.`);
  if (r.items.some((x) => x.tokens === null)) T.push('Tool servers add their own tool lists on top. Weigh each with mcp-lint.'); if (r.cuts.length) { T.push('', `Worth cutting (about ${r.save} tokens in all):`); for (const c of r.cuts.slice(0, 15)) T.push(`${String(c.tokens).padStart(6)}  ${c.file}:${c.line}  ${c.msg}`); if (r.cuts.length > 15) T.push(`        ... ${r.cuts.length - 15} more`); } return { text: T.join('\n'), json: r, code: 0 };
});
