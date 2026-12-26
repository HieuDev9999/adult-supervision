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
import { spawnSync } from 'node:child_process';

export const HELP = `
context-pack: collect the files that answer one question, within a token budget, as one paste for any chat model.

  context-pack "why does login redirect twice" src/            print the pack
  context-pack "add CSV export to reports" . --budget 20000    set the size (default 12000 tokens)
  context-pack "..." . --out pack.md                           write to a file

  --include LIST   files that must be in, separated by commas
  --list           only show what would be picked, and why
  --json           machine output

Ranks files by how well their words fit the question, follows imports from the best ones, sends the most useful files
whole, and sends the matching parts of long files, and an outline of the rest.
`;
export const tokens = (s) => Math.ceil(s.length / 3.6); const EXT = ['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '.py', '.go', '.rs', '.rb', '.java', '.kt', '.php', '.cs', '.swift', '.vue', '.svelte', '.css', '.scss', '.html', '.sql', '.graphql', '.prisma', '.md', '.json', '.yaml', '.yml', '.toml', '.sh', '.c', '.h', '.cpp', '.ex', '.lua', '.dart'];
const STOP = new Set('a an is in on to of it do we if at by be or my as so no the and for with that this from when does what why how are was not but into out can you should would could there here have has had its our your they them then than which will just like also some any all add make fix use using file code function class return const let var import export new'.split(' ')), stem = (w) => (w.length > 5 ? w.replace(/(ingly|edly|ations?|ments?|ing|ies|ers?|ed|es|s)$/, '') : w);
export const words = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').toLowerCase().match(/[a-z][a-z0-9]{1,}|[\u00c0-\u024f\u1e00-\u1eff\w]{2,}/g)?.filter((w) => !STOP.has(w)).map(stem) || [];
export function outline(text, file) { const out = [], L = text.split('\n'); const re = /\.py$/.test(file) ? /^\s*(class|def|async def)\s+\w+/ : /\.(css|scss)$/.test(file) ? /^[^\s{}@/][^{]*\{/ : /\.md$/.test(file) ? /^#{1,4}\s/ : /^\s*(export\b|(?:public|private|protected|static|async|abstract|final|pub(?:\([^)]*\))?)\s|function\s+\w|class\s+\w|interface\s+\w|type\s+\w+\s*=|enum\s+\w|func\s|fn\s+\w|impl\b|struct\s+\w|trait\s+\w|def\s+\w|module\s+\w|CREATE\s+TABLE)/i; L.forEach((l, i) => { if (re.test(l) && l.length < 300) out.push(`${i + 1}: ${l.trimEnd().replace(/\{\s*$/, '{ ... }')}`); }); return out.slice(0, 80).join('\n'); }
/** The parts of a long file that fit the question best, with their line numbers. */
export function excerpt(text, q, room) {
  const L = text.split('\n'), blocks = []; let s = 0; for (let i = 1; i <= L.length; i++) if (i === L.length || (i - s >= 6 && /^\S/.test(L[i]) && !/^[)}\]]/.test(L[i])) || i - s >= 60) { blocks.push([s, i]); s = i; }
  const sc = blocks.map(([a, b]) => { const w = words(L.slice(a, b).join('\n')), set = new Set(w); return q.reduce((n, t) => n + (set.has(t) ? 1 + Math.min(1, w.filter((x) => x === t).length / 6) : 0), 0) / Math.sqrt(1 + (b - a) / 40); }), pick = []; let used = 0; for (const i of [...sc.keys()].sort((x, y) => sc[y] - sc[x])) { if (sc[i] <= 0 || sc[i] < Math.max(...sc) * 0.4) break; const t = tokens(L.slice(...blocks[i]).join('\n')); if (used + t > room) continue; used += t; pick.push(i); }
  let last = 0; const out = []; for (const i of pick.sort((x, y) => x - y)) { const [a, b] = blocks[i]; if (a > last) out.push(`... lines ${last + 1} to ${a} left out`); L.slice(a, b).forEach((l, k) => out.push(`${a + k + 1}: ${l}`)); last = b; } if (pick.length && last < L.length) out.push(`... lines ${last + 1} to ${L.length} left out`); return out.join('\n');
}
function imports(text, file, all) { const out = [], dir = path.dirname(file), tryAt = (p) => { for (const x of ['', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.vue', '.svelte', '.py', '/index.ts', '/index.tsx', '/index.js', '/__init__.py']) { const q = path.normalize(p + x); if (all.has(q)) return q; if (/\.js$/.test(p)) { const t = path.normalize(p.replace(/\.js$/, '.ts')); if (all.has(t)) return t; } } return null; }; for (const m of text.matchAll(/(?:from|import|require\(|import\()\s*['"](\.{1,2}\/[^'"]+)['"]/g)) { const q = tryAt(path.join(dir, m[1])); if (q) out.push(q); } for (const m of text.matchAll(/['"](?:@|~)\/([^'"]+)['"]/g)) for (const b of ['src', 'app', '.']) { const root = [...all][0]?.split(path.sep)[0]; const q = tryAt(path.join(b, m[1])) || (root && tryAt(path.join(root, b, m[1]))); if (q) { out.push(q); break; } } if (/\.py$/.test(file)) for (const m of text.matchAll(/^\s*from\s+(\.*)([\w.]*)\s+import/gm)) { const q = tryAt(m[1] ? path.join(dir, '../'.repeat(m[1].length - 1), m[2].replace(/\./g, '/')) : m[2].replace(/\./g, '/')); if (q) out.push(q); } return [...new Set(out)]; }
/** Rank files for a question. BM25 over split identifiers, a bonus for names, then one spread along imports. */
export function rank(question, docs) {
  const q = [...new Set(words(question))], N = docs.length, df = new Map(), D = docs.map((d) => { const w = words(d.text.slice(0, 200000)), tf = new Map(); for (const x of w) tf.set(x, (tf.get(x) || 0) + 1); for (const x of tf.keys()) df.set(x, (df.get(x) || 0) + 1); return { ...d, tf, len: w.length, name: words(d.file) }; }), avg = D.reduce((s, d) => s + d.len, 0) / (N || 1);
  const lit = [...question.matchAll(/[`'"]([^`'"]{3,80})[`'"]|\b([A-Za-z_]\w*[A-Z_]\w*)\b/g)].map((m) => m[1] || m[2]); for (const d of D) { d.score = 0; d.hits = []; for (const t of q) { const f = d.tf.get(t) || 0, idf = Math.log(1 + (N - (df.get(t) || 0) + 0.5) / ((df.get(t) || 0) + 0.5)); if (f) { d.score += (idf * f * 2.2) / (f + 1.2 * (0.25 + (0.75 * d.len) / avg)); d.hits.push(t); } if (d.name.includes(t)) d.score += idf * 1.6; } for (const s of lit) if (d.text.includes(s)) { d.score += 6; d.hits.push(s); } if (/(^|[/._-])(test|spec|tests|__tests__)([/._-]|$)/.test(d.file) && !/\btests?\b/i.test(question)) d.score *= 0.55; if (/\.(md|json|ya?ml|toml)$/.test(d.file)) d.score *= 0.6; if (/(package-lock|pnpm-lock|yarn\.lock|\.min\.)/.test(d.file)) d.score = 0; }
  const all = new Set(docs.map((d) => d.file)), by = new Map(D.map((d) => [d.file, d])), base = new Map(D.map((d) => [d.file, d.score])); for (const d of D) for (const i of imports(d.text, d.file, all)) { const t = by.get(i); const give = base.get(d.file) * 0.25; if (give > t.score * 0.2) (t.via ||= []).push(d.file); t.score += give / 2; d.score += base.get(i) * 0.12; } return D.sort((a, b) => b.score - a.score || a.file.localeCompare(b.file));
}
export function pack(question, docs, budget = 12000, must = []) {
  const R = rank(question, docs), top = R[0]?.score || 0, chosen = [], room = () => budget - used; let used = 150; const inc = (d, mode, text) => { const t = tokens(text) + 20; used += t; chosen.push({ file: d.file, mode, tokens: t, score: +d.score.toFixed(2), why: must.includes(d.file) ? 'asked for' : d.hits.length ? `matches ${d.hits.slice(0, 5).join(', ')}` : `imported by ${d.via?.[0]}`, text }); };
  for (const m of must) { const d = R.find((x) => x.file === m); if (!d) throw new Usage(`--include: no such file in the pack folder: ${m}`); inc(d, 'whole', d.text); } for (const d of R) { if (must.includes(d.file) || d.score <= 0 || d.score < top * 0.08) continue; const t = tokens(d.text) + 20, strong = d.score >= top * 0.35; if (strong && t <= room() * 0.7) inc(d, 'whole', d.text); else { if (strong && t > 400) { const x = excerpt(d.text, [...new Set(words(question))], room() * 0.45); if (x) { inc(d, 'excerpt', x); if (room() < 200) break; continue; } } const o = outline(d.text, d.file); if (o && tokens(o) + 20 <= room()) inc(d, 'outline', o); } if (room() < 200) break; } return { chosen, used, considered: docs.length, ranked: R };
}
await runCli(import.meta.url, HELP, { budget: 'num', include: 'list', out: 'str', list: 'bool' }, (o) => {
  const [q, ...roots] = o._; if (!q) throw new Usage('Give a question first, then folders'); const at = roots.length ? roots : ['.'], r = spawnSync('git', ['ls-files', '-co', '--exclude-standard', '-z', '--', ...at], { encoding: 'utf8', maxBuffer: 1 << 28 }); let files = r.status === 0 && r.stdout ? r.stdout.split('\0').filter((f) => EXT.some((e) => f.endsWith(e)) && !f.split('/').some((p) => SKIP_DIRS.has(p)) && fs.existsSync(f)) : listFiles(at, EXT).map((f) => path.normalize(f)); files = files.filter((f) => fs.statSync(f).size < 400000 && !/(^|\/)\.env/.test(f)); if (!files.length) throw new Usage('No source files found there'); if (process.argv.includes('--out') && o.out) files = files.filter((f) => path.resolve(f) !== path.resolve(o.out));
  const docs = files.map((file) => ({ file: path.normalize(file), text: readText(file) })), whole = docs.reduce((s, d) => s + tokens(d.text), 0), p = pack(q, docs, o.budget ?? 12000, (o.include || []).map((f) => path.normalize(f))), brief = p.chosen.map((c) => `${String(c.tokens).padStart(6)}  ${c.mode.padEnd(7)} ${c.file}  (${c.why})`), note = `${p.chosen.length} of ${p.considered} files, about ${p.used} tokens${p.used < whole * 0.9 ? ` instead of ${whole}` : ''}.`; const json = { question: q, tokens: p.used, repoTokens: whole, files: p.chosen.map(({ text, ...c }) => c) };
  if (!p.chosen.length) return { text: 'No file matches those words. Name a function, a file or an error message.', json, code: 1 }; if (o.list) return { text: [...brief, '', note].join('\n'), json }; const md = [`# Question`, '', q, '', `# Code`, '', `These files were picked from ${p.considered}. "Outline" means only signatures are shown, and "excerpt" means only the parts that fit the question, both with line numbers. If you need a file that is not here, name it instead of guessing.`, '', ...p.chosen.flatMap((c) => { const f = '`'.repeat(Math.max(3, ...[...c.text.matchAll(/`{3,}/g)].map((m) => m[0].length + 1))); return [`## ${c.file}${c.mode === 'whole' ? '' : ` (${c.mode})`}`, '', f + path.extname(c.file).slice(1), c.text.trimEnd(), f, '']; })].join('\n'); if (o.out) { fs.writeFileSync(o.out, md); return { text: [...brief, '', note, `Wrote ${o.out}`].join('\n'), json }; } console.error(note); return { text: md, json };
});
