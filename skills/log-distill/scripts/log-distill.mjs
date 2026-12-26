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
import { spawn } from 'node:child_process';
import os from 'node:os';

export const HELP = `
log-distill: run a noisy command and hand the model only the part that matters.

  log-distill -- npm test                 run it, keep the full log on disk, print the digest
  log-distill build.log                   shrink a log that already exists
  some-command 2>&1 | log-distill         shrink a pipe

  --max N      most lines to print (default 60)
  --context N  lines kept around each error (default 3)
  --keep RE    always keep lines that match this pattern
  --json       machine output

The exit code of the command is passed on. Repeated lines are counted, not repeated. The full log stays on disk, so
nothing is lost: the digest says where it is.
`;
export const tokens = (s) => Math.ceil(s.length / 3.7); const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07]*(?:\x07|\x1b\\)/g;
const ERR = /\b(error|fail(ed|ure|ures|ing)?|fatal|panic(ked)?|exception|traceback|unhandled|cannot|could not|not found|undefined reference|segfault|denied|refused|timed? ?out|ERR!|E\d{3,4}|TS\d{3,5})\b|^\s*(✗|✕|✖|×|●|not ok)\s|^E\s{2,}|AssertionError|\bexpected\b.*\b(received|got|but)\b|^\s*(Expected|Received|Actual)\b/i, WARN = /\bwarn(ing)?\b|deprecat/i, NOERR = /\b(0|no) (errors?|fail(ed|ures?|ing)?|problems|vulnerabilities|warnings)\b|error(s)?[:=]\s*0\b|\bfail(ed)?[:=]?\s*0\b|\bpass(ed)?\b.*\b0 failed/i;
const SUM = /^\s*(#\s)?(tests?|test suites|test files|suites|pass(ed|es|ing)?|fail(ed|ures|ing)?|snapshots|duration(?!_ms:)|ran \d+|found \d+|=+ .*(passed|failed|error).* =+|\d+ (passing|failing|pending|passed|failed)|FAILED \(|OK\b|BUILD (SUCCESS|FAIL)|✖ \d+ problems)/i, FRAME = /^\s+at\s|^\s+File ".*", line \d+|^\s+\.{3} \d+ more|^\s*\d+:\s+0x/, VENDOR = /node_modules|node:internal|\(internal\/|site-packages|lib\/python3|\/rustc\/|\/usr\/lib|java\.base|<anonymous>/;
const GOOD = /^\s*(ok \d+\b|[\u2713\u2714\u221A]\s|PASS\b|# Subtest:|\S+ PASSED\b|--- PASS)/;
const shape = (l) => l.replace(/\d+(\.\d+)?/g, '#').replace(/0x[0-9a-f]+/gi, '#').replace(/[0-9a-f]{12,}/gi, '#').trim();
/** Shrink a log to errors with context, first and last lines, summaries, and counts of what repeats. */
export function distill(text, { max = 60, context = 3, keep } = {}) {
  const raw = text.replace(ANSI, '').replace(/\r\n/g, '\n').split('\n').map((l) => l.slice(l.lastIndexOf('\r') + 1).trimEnd()); while (raw.length && !raw.at(-1)) raw.pop(); const n = raw.length; if (!n) return { lines: 0, text: '', errors: 0, warnings: 0 };
  const count = new Map(), score = new Float64Array(n), isErr = raw.map((l) => ERR.test(l) && !NOERR.test(l) && !GOOD.test(l)), firstOf = new Map(); raw.forEach((l, i) => { const k = shape(l); if (!k) return; count.set(k, (count.get(k) || 0) + 1); if (!firstOf.has(k)) firstOf.set(k, i); });
  let errors = 0, warnings = 0; for (let i = 0; i < n; i++) { const l = raw[i], k = shape(l), first = firstOf.get(k) === i; if (FRAME.test(l)) { if (!VENDOR.test(l)) score[i] += 5; continue; } if (isErr[i]) { errors++; if (first) { score[i] += 10; for (let j = 1; j <= context; j++) { if (i - j >= 0) score[i - j] += 4 / j; if (i + j < n && !(count.get(shape(raw[i + j])) > 3)) score[i + j] += 6 / j; } } } else if (WARN.test(l) && !NOERR.test(l)) { warnings++; if (first) score[i] += 1.5; } if (SUM.test(l) && i > n * 0.5) score[i] += 9; if (i >= n - 5) score[i] += 5; if (i < 2) score[i] += 3; if (keep && keep.test(l)) score[i] += 50; if (/^\s*(>|\^|\||\d+\s*\|)/.test(l)) score[i] += 1; if (!first && (!SUM.test(l) || count.get(k) > 6) && !/^\s*[|^>]/.test(l) && count.get(k) > 2) score[i] *= 0.1; }
  const firstErr = isErr.indexOf(true); if (firstErr >= 0) for (let j = firstErr; j < Math.min(n, firstErr + 12); j++) if (count.get(shape(raw[j])) <= 3 || firstOf.get(shape(raw[j])) === j) score[j] += 6 - (j - firstErr) * 0.4;
  raw.forEach((l, i) => { if (GOOD.test(l) && score[i] < 50) score[i] = 0; });
  const pick = new Set([...score.keys()].filter((i) => score[i] >= 1 && raw[i].trim()).sort((a, b) => score[b] - score[a] || a - b).slice(0, max)); if (n <= max) raw.forEach((_, i) => pick.add(i)); const out = []; let last = -1; for (const i of [...pick].sort((a, b) => a - b)) { if (i - last > 1) { const hid = i - last - 1; out.push(`  [${plural(hid, 'line')} left out]`); } const c = count.get(shape(raw[i])); out.push(raw[i].slice(0, 400) + (n > max && c > 2 && firstOf.get(shape(raw[i])) === i ? `   (x${c})` : '')); last = i; } if (last < n - 1) out.push(`  [${plural(n - 1 - last, 'line')} left out]`); return { lines: n, errors, warnings, text: out.join('\n') };
}
await runCli(import.meta.url, HELP, { max: 'num', context: 'num', keep: 'str' }, async (o) => {
  let keep; if (o.keep) try { keep = new RegExp(o.keep, 'i'); } catch { throw new Usage(`--keep is not a valid pattern: ${o.keep}`); } let text, code = 0, saved = null, cmd = null; const dd = process.argv.indexOf('--');
  if (dd > 0) {
    cmd = process.argv.slice(dd + 1); if (!cmd.length) throw new Usage('Give a command after --'); const buf = []; code = await new Promise((ok) => { const p = spawn(cmd[0], cmd.slice(1), { stdio: ['inherit', 'pipe', 'pipe'], env: { ...process.env, NO_COLOR: '1' }, shell: process.platform === 'win32' }); for (const s of [p.stdout, p.stderr]) s.on('data', (d) => buf.push(d)); p.on('error', (e) => { buf.push(Buffer.from(`${e.message}\n`)); ok(127); }); p.on('close', (c, sig) => ok(c ?? (sig ? 128 : 0))); });
    text = Buffer.concat(buf).toString('utf8'); saved = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'log-distill-')), 'full.log'); fs.writeFileSync(saved, text);
  } else { if (o._[0] && o._[0] !== '-') saved = path.resolve(o._[0]); text = readText(o._[0]); }
  const d = distill(text, { max: o.max ?? 60, context: o.context ?? 3, keep }), a = tokens(text), b = tokens(d.text), T = [d.text || '(no output)', '', `${cmd ? `"${cmd.join(' ')}" ended with exit code ${code}. ` : ''}${plural(d.lines, 'line')}, about ${a} tokens, shrunk to about ${b}${a > b ? ` (${Math.floor((1 - b / a) * 100)}% less)` : ''}.${saved ? ` Full log: ${saved}` : ''}`]; return { text: T.join('\n'), json: { exitCode: code, lines: d.lines, errors: d.errors, warnings: d.warnings, tokensBefore: a, tokensAfter: b, fullLog: saved, digest: d.text }, code };
});
