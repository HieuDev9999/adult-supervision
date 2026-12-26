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
attempt-ledger: remember what was already tried, so the next session does not try it again.

  attempt-ledger add --goal "stop double redirect" --tried "clear cookie on logout" --result failed --why "cookie is httpOnly"
  attempt-ledger check "clear the session cookie when logging out"     has this been tried?
  attempt-ledger brief                                                  short summary for a new session

  --files LIST     files involved, separated by commas
  --goal TEXT      with brief: only attempts for goals like this
  --ledger FILE    where to keep it (default .attempts.jsonl)
  --json           machine output

Results are worked, failed or partial. "check" exits 1 when a similar attempt failed before.
`;
const STOP = new Set('the and for with that this from when then into onto was were are is be to of in on at by it a an or not but so if as'.split(' ')), SYN = { delete: 'remove', drop: 'remove', clear: 'remove', erase: 'remove', logout: 'signout', logoff: 'signout', login: 'signin', retry: 'repeat', rerun: 'repeat', upgrade: 'update', bump: 'update', increase: 'raise', bigger: 'raise', larger: 'raise', reduce: 'lower', decrease: 'lower', smaller: 'lower', switch: 'replace', swap: 'replace', change: 'replace', disable: 'off', memoize: 'cache', memo: 'cache', dependency: 'package', library: 'package', async: 'await', wait: 'await', db: 'database', config: 'setting', settings: 'setting' };
export const terms = (s) => (s.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/\blog(?:ging|ged)?[ -](out|off|in)\b/g, (_, x) => (x === 'in' ? 'login' : 'logout')).match(/[\p{L}\p{N}_]{2,}/gu) || []).filter((w) => !STOP.has(w)).map((w) => { const t = w.length > 4 ? w.replace(/(ing|ied|ies|ed|es|s)$/, '') : w; return SYN[w] || SYN[t] || SYN[t + 'e'] || t; });
/** Cosine similarity with rare words weighted up. Goal words count half as much as what was tried. */
export function similar(text, entries) { const N = entries.length + 1, df = new Map(), docs = entries.map((e) => { const m = new Map(); for (const [s, w] of [[e.tried, 1], [e.goal || '', 0.5], [(e.files || []).join(' '), 0.3]]) for (const t of terms(s)) m.set(t, Math.max(m.get(t) || 0, w)); for (const t of m.keys()) df.set(t, (df.get(t) || 0) + 1); return m; }), idf = (t) => Math.log(1 + N / (1 + (df.get(t) || 0))), q = new Map(terms(text).map((t) => [t, 1])), norm = (m, only) => Math.sqrt([...m].filter(([t, w]) => !only || w === 1).reduce((s, [t, w]) => s + (w * idf(t)) ** 2, 0)) || 1, nq = norm(q); return entries.map((e, i) => { let dot = 0; for (const [t] of q) if (docs[i].has(t)) dot += docs[i].get(t) * idf(t) ** 2; return { ...e, score: Math.min(1, dot / (nq * norm(docs[i], true))) }; }).sort((a, b) => b.score - a.score); }
export const load = (f) => (!fs.existsSync(f) ? [] : fs.readFileSync(f, 'utf8').split('\n').flatMap((l) => { if (!l.trim()) return []; try { const e = JSON.parse(l); return e && typeof e.tried === 'string' ? [e] : []; } catch { return []; } }));
const line = (e) => `${e.result.padEnd(7)} ${e.at.slice(0, 10)}  ${e.tried}${e.why ? `\n        because: ${e.why}` : ''}${e.files?.length ? `\n        files: ${e.files.join(', ')}` : ''}`;
await runCli(import.meta.url, HELP, { goal: 'str', tried: 'str', result: 'str', why: 'str', files: 'list', ledger: 'str', min: 'num' }, (o) => {
  const [cmd, ...rest] = o._, f = o.ledger || '.attempts.jsonl', all = load(f), sha = () => { const r = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : undefined; };
  if (cmd === 'add') { if (!o.tried || !o.result) throw new Usage('add needs --tried and --result'); if (!['worked', 'failed', 'partial'].includes(o.result)) throw new Usage('--result is worked, failed or partial'); if (o.result !== 'worked' && !o.why) throw new Usage('Say why it did not work, with --why. That is the part the next session needs.'); const e = { at: new Date().toISOString(), goal: o.goal, tried: o.tried, result: o.result, why: o.why, files: o.files, commit: sha() }; fs.appendFileSync(f, JSON.stringify(e) + '\n'); return { text: `Noted. ${plural(all.length + 1, 'attempt')} on record in ${f}.`, json: e }; }
  if (cmd === 'check') { const t = rest.join(' ') || o.tried; if (!t) throw new Usage('check needs a description of what you are about to try'); const hit = similar(t, all).filter((e) => e.score >= (o.min ?? 0.45)).slice(0, 5), bad = hit.filter((e) => e.result === 'failed'); return { text: hit.length ? [bad.length ? 'Something like this already failed:' : 'Related attempts:', ...hit.map((e) => `${Math.round(e.score * 100)}% alike  ${line(e)}`), ...(bad.length ? ['', 'Only try it again if the reason above no longer holds.'] : [])].join('\n') : 'Nothing like this is on record.', json: hit, code: bad.length ? 1 : 0 }; }
  if (cmd === 'brief') { let L = all; if (o.goal) { const g = new Set(terms(o.goal)); L = all.filter((e) => terms(`${e.goal || ''} ${e.tried}`).some((t) => g.has(t))); } if (!L.length) return { text: 'No attempts on record.', json: [] }; const by = new Map(); for (const e of L) { const k = e.goal || 'No goal given'; by.set(k, [...(by.get(k) || []), e]); } const T = ['What was already tried. Do not repeat a failed attempt unless its reason no longer holds.']; for (const [g, es] of by) { const done = es.some((e) => e.result === 'worked'); T.push('', `${g}${done ? '  (solved)' : ''}`); for (const e of done ? es.filter((x) => x.result === 'worked') : es.slice(-8)) T.push('  ' + line(e).replace(/\n/g, '\n  ')); } return { text: T.join('\n'), json: L }; }
  throw new Usage(cmd ? `Unknown command "${cmd}"` : 'Give a command: add, check or brief');
});
