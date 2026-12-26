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
model-router: learn from your own results which model to use for which kind of work.

  model-router init --models "haiku:1,sonnet:3,opus:5"    names with their price beside each other
  model-router pick --kind tests                          prints one model name
  model-router log --kind tests --model haiku --ok yes    say how it went
  model-router pick --kind tests --after haiku            haiku failed: who is next?
  model-router report                                     what it has learned
  model-router simulate                                   watch it learn on made-up numbers

  --file F      where results are kept (default .model-router.json)
  --fail N      what a failed try costs you, on the same scale as the prices (default: the dearest model twice)
  --safe        no trying things out: pick what looks best now
  --seed N      same choices every time
  --json        machine output

It balances trying a cheaper model against using what already works (Thompson sampling on success rates).
`;
export const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
function gamma(k, r) { if (k < 1) return gamma(k + 1, r) * r() ** (1 / k); const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d); for (;;) { let x, v; do { x = Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()); v = 1 + c * x; } while (v <= 0); v **= 3; if (Math.log(1 - r()) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v; } }
export const beta = (a, b, r) => { const x = gamma(a, r); return x / (x + gamma(b, r)); };
/** Beliefs about one model on one kind of work. Results on other kinds count a little, and old results fade. */
export function belief(st, model, kind) {
  let s = 0, f = 0, os = 0, of = 0; const n = st.log.length; st.log.forEach((l, i) => { if (l.model !== model) return; const w = 0.5 ** ((n - 1 - i) / 200); if (l.kind === kind) l.ok ? (s += w) : (f += w); else l.ok ? (os += w) : (of += w); });
  const at = [...st.models].sort((a, b) => a.price - b.price).findIndex((m) => m.name === model), lean = st.models.length > 1 ? 0.62 + (0.26 * at) / (st.models.length - 1) : 0.75, p = (lean * 3 + os) / (3 + os + of), w = Math.min(4, 2 + (os + of) / 10); return { a: p * w + s, b: (1 - p) * w + f, seen: st.log.filter((l) => l.model === model && l.kind === kind).length };
}
export function pick(st, kind, { r = Math.random, safe, after, fail } = {}) {
  const top = Math.max(...st.models.map((m) => m.price)), lost = fail ?? st.fail ?? top * 2; let pool = st.models; if (after) { const x = st.models.find((m) => m.name === after); if (!x) throw new Usage(`"${after}" is not one of your models`); pool = st.models.filter((m) => m.price > x.price); if (!pool.length) return { model: null, why: `Nothing is stronger than ${after}. Split the task, or give it more to go on` }; }
  const rows = pool.map((m) => { const q = belief(st, m.name, kind), mean = q.a / (q.a + q.b), p = safe ? mean : beta(q.a, q.b, r); return { model: m.name, price: m.price, mean, seen: q.seen, cost: m.price + (1 - p) * lost }; }).sort((a, b) => a.cost - b.cost), b = rows[0]; return { model: b.model, why: b.seen ? `${b.model} is likely to work about ${Math.round(b.mean * 100)}% of the time on ${kind}, after ${plural(b.seen, 'try', 'tries')}` : `${b.model} has not been tried on ${kind} yet`, rows };
}
export function simulate(seed = 1, rounds = 400) {
  const truth = { rename: { small: 0.97, mid: 0.98, large: 0.99 }, tests: { small: 0.72, mid: 0.93, large: 0.96 }, debugging: { small: 0.2, mid: 0.55, large: 0.88 } }, st = { models: [{ name: 'small', price: 1 }, { name: 'mid', price: 3 }, { name: 'large', price: 8 }], log: [] }, r = rng(seed), kinds = Object.keys(truth), late = {}, real = (m, k) => st.models.find((x) => x.name === m).price + (1 - truth[k][m]) * 16; let spent = 0, big = 0, best = 0;
  for (let i = 0; i < rounds; i++) { const k = kinds[Math.floor(r() * kinds.length)], m = pick(st, k, { r }).model; st.log.push({ kind: k, model: m, ok: r() < truth[k][m] }); if (i >= rounds / 2) { (late[k] ||= {})[m] = (late[k][m] || 0) + 1; spent += real(m, k); big += real('large', k); best += Math.min(...st.models.map((x) => real(x.name, k))); } } return { late, spent, big, best, rounds };
}
const load = (f) => { if (!fs.existsSync(f)) throw new Usage(`${f} is not there. Start with: model-router init --models "small:1,large:5"`); const s = JSON.parse(readText(f)); s.log ||= []; return s; };
await runCli(import.meta.url, HELP, { models: 'str', kind: 'str', model: 'str', ok: 'str', after: 'str', file: 'str', fail: 'num', safe: 'bool', seed: 'num', note: 'str' }, (o) => {
  const f = o.file || '.model-router.json', cmd = o._[0], save = (st) => { fs.writeFileSync(`${f}.tmp`, JSON.stringify(st, null, 1) + '\n'); fs.renameSync(`${f}.tmp`, f); };
  if (cmd === 'init') { const M = (o.models || '').split(',').map((x) => /^\s*(.+?):(\d+(?:\.\d+)?)\s*$/.exec(x)).filter(Boolean).map((m) => ({ name: m[1], price: +m[2] })); if (M.length < 2) throw new Usage('Give at least two models with prices, like --models "small:1,large:5"'); const old = fs.existsSync(f) ? load(f) : null, st = { ...(old || {}), models: M, ...(o.fail ? { fail: o.fail } : {}), log: old?.log || [] }; save(st); return { text: old ? `Updated the models in ${f}. The ${plural(st.log.length, 'result')} in it stay.` : `Wrote ${f} with ${plural(M.length, 'model')}.`, json: st }; }
  if (cmd === 'simulate') { const s = simulate(o.seed ?? 1), T = [`Made-up success rates, ${s.rounds} tasks. What it picked in the second half:`, '']; for (const [k, v] of Object.entries(s.late)) T.push(`${k.padEnd(10)} ${Object.entries(v).sort((a, b) => b[1] - a[1]).map(([m, n]) => `${m} ${n}`).join(', ')}`); T.push('', `Cost with failures counted: ${Math.round(s.spent)}. Always the large model: ${Math.round(s.big)}. Best possible: ${Math.round(s.best)}.`); return { text: T.join('\n'), json: s }; }
  if (!['pick', 'log', 'report'].includes(cmd)) throw new Usage('Use init, pick, log, report or simulate'); const st = load(f); if (cmd !== 'report' && !o.kind) throw new Usage('Say what kind of work it is, with --kind'); const kind = (o.kind || '').trim().toLowerCase();
  if (cmd === 'pick') { const p = pick(st, kind, { r: o.seed !== undefined ? rng(o.seed) : Math.random, safe: o.safe, after: o.after, fail: o.fail }); if (!p.model) return { text: p.why, json: p, code: 1 }; if (!o.json) process.stderr.write(`${p.why}\n`); return { text: p.model, json: p }; }
  if (cmd === 'log') { if (!st.models.some((m) => m.name === o.model)) throw new Usage(`--model must be one of ${st.models.map((m) => m.name).join(', ')}`); if (!/^(yes|no|y|n|true|false|1|0)$/i.test(o.ok || '')) throw new Usage('Say how it went: --ok yes or --ok no'); const ok = /^(yes|y|true|1)$/i.test(o.ok); st.log.push({ kind, model: o.model, ok, ...(o.note ? { note: o.note } : {}), at: new Date().toISOString().slice(0, 10) }); st.log = st.log.slice(-5000); save(st); return { text: `Noted: ${o.model} ${ok ? 'worked' : 'failed'} on ${kind}.`, json: { count: st.log.length } }; }
  const kinds = [...new Set(st.log.map((l) => l.kind))].sort(); if (!kinds.length) return { text: 'Nothing logged yet.', json: { kinds: [] } }; const T = [`${'kind'.padEnd(16)}${st.models.map((m) => m.name.slice(0, 13).padStart(15)).join('')}   use now`], J = []; for (const k of kinds) { const p = pick(st, k, { safe: true, fail: o.fail }); J.push({ kind: k, use: p.model, rows: p.rows }); T.push(`${k.slice(0, 15).padEnd(16)}${st.models.map((m) => { const L = st.log.filter((l) => l.kind === k && l.model === m.name); return (L.length ? `${L.filter((l) => l.ok).length} of ${L.length}` : '-').padStart(15); }).join('')}   ${p.model}`); }
  const spent = st.log.reduce((s, l) => s + (st.models.find((m) => m.name === l.model)?.price || 0), 0), top = Math.max(...st.models.map((m) => m.price)) * st.log.length; T.push('', `${plural(st.log.length, 'result')}. Price of these runs: ${+spent.toFixed(1)}, against ${+top.toFixed(1)} with the dearest model every time.`); return { text: T.join('\n'), json: { kinds: J, spent, top } };
});
