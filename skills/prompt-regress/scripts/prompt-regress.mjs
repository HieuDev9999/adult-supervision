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

export const HELP = `
prompt-regress: tests for prompts. Run the same cases against any command and see what a change broke.

  prompt-regress cases.json                          run the cases
  prompt-regress cases.json --cmd "claude -p"        use another command, for example another model
  prompt-regress cases.json --runs 5                 repeat each case and measure how steady it is
  prompt-regress cases.json --save base.json         keep these results
  prompt-regress cases.json --against base.json      compare with kept results
  prompt-regress --example                           print a sample file

  --only TEXT     run the cases whose name contains this
  --jobs N        cases at the same time (default 4)
  --timeout S     seconds for each run (default 120)
  --json          machine output

The prompt goes to the command on standard input. Checks: contains, excludes, matches, json, schema, maxWords,
minWords, equals, and "run" for your own command, which passes when it exits with 0.
`;
const EXAMPLE = { command: 'claude -p --model haiku', prompt: 'Extract the order as JSON with "item" and "qty" (a number). Reply with JSON only.\n\n{{text}}', cases: [{ name: 'plain order', vars: { text: 'Two blue mugs please' }, checks: [{ json: true }, { schema: { type: 'object', required: ['item', 'qty'], properties: { qty: { type: 'integer' } } } }, { matches: '"qty":\\s*2' }] }, { name: 'nothing ordered', vars: { text: 'What time do you open?' }, checks: [{ json: true }, { excludes: 'mug' }, { maxWords: 30 }] }] };
export const fill = (t, v) => t.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (m, k) => { if (!(k in (v || {}))) throw new Usage(`The prompt needs {{${k}}}, but a case does not give it`); return typeof v[k] === 'string' ? v[k] : JSON.stringify(v[k]); });
export function exec(cmd, input, ms) { return new Promise((ok) => { const c = spawn(cmd, { shell: true, detached: process.platform !== 'win32' }); let out = '', err = '', dead = false; const kill = () => { dead = true; try { process.platform === 'win32' ? c.kill() : process.kill(-c.pid, 'SIGKILL'); } catch { /* already gone */ } }, t = setTimeout(kill, ms); c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { err += d; }); c.stdin.on('error', () => {}); c.on('error', (e) => { clearTimeout(t); ok({ out, err: e.message, code: 127 }); }); c.on('close', (code) => { clearTimeout(t); ok({ out, err, code: dead ? null : code }); }); c.stdin.end(input); }); }
const strip = (s) => s.trim().replace(/^```\w*\n([\s\S]*?)\n?```$/, '$1').trim(), type = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);
export function fits(v, s, at = '$') { const E = [], t = type(v); if (s.type && ![].concat(s.type).some((x) => x === t || (x === 'number' && t === 'integer'))) return [`${at} is ${t}, not ${[].concat(s.type).join(' or ')}`]; if (s.enum && !s.enum.some((x) => JSON.stringify(x) === JSON.stringify(v))) E.push(`${at} is not one of ${s.enum.join(', ')}`); if (t === 'object') { for (const k of s.required || []) if (!(k in v)) E.push(`${at}.${k} is missing`); for (const [k, x] of Object.entries(s.properties || {})) if (k in v) E.push(...fits(v[k], x, `${at}.${k}`)); if (s.additionalProperties === false) for (const k of Object.keys(v)) if (!(k in (s.properties || {}))) E.push(`${at}.${k} is not allowed`); } if (t === 'array' && s.items) v.forEach((x, i) => E.push(...fits(x, s.items, `${at}[${i}]`))); if (typeof v === 'number') { if (v < s.minimum) E.push(`${at} is below ${s.minimum}`); if (v > s.maximum) E.push(`${at} is above ${s.maximum}`); } return E; }
export async function check(c, out, ms) {
  const low = out.toLowerCase(), words = out.trim().split(/\s+/).filter(Boolean).length, parse = () => { try { return [JSON.parse(strip(out))]; } catch { return null; } }, E = [], KNOWN = ['contains', 'excludes', 'matches', 'json', 'schema', 'maxWords', 'minWords', 'equals', 'run']; for (const k of Object.keys(c)) if (!KNOWN.includes(k)) throw new Usage(`Unknown check "${k}". Known: ${KNOWN.join(', ')}`);
  for (const x of [].concat(c.contains ?? [])) if (!low.includes(x.toLowerCase())) E.push(`does not contain "${x}"`); for (const x of [].concat(c.excludes ?? [])) if (low.includes(x.toLowerCase())) E.push(`contains "${x}"`); if (c.matches && !new RegExp(c.matches, c.flags || 'm').test(out)) E.push(`does not match /${c.matches}/`); if (c.equals !== undefined && out.trim() !== String(c.equals).trim()) E.push('is not the expected text'); if (c.json && !parse()) E.push('is not valid JSON'); if (c.schema) { const p = parse(); E.push(...(p ? fits(p[0], c.schema) : ['is not valid JSON'])); } if (c.maxWords && words > c.maxWords) E.push(`has ${words} words, over ${c.maxWords}`); if (c.minWords && words < c.minWords) E.push(`has ${words} words, under ${c.minWords}`); if (c.run) { const r = await exec(c.run, out, ms); if (r.code !== 0) E.push(`"${c.run}" exited with ${r.code}${r.err.trim() ? `: ${r.err.trim().split('\n').pop().slice(0, 100)}` : ''}`); } return E;
}
/** Lower and upper bound of the true pass rate, 95% sure (Wilson). */
export function range(k, n) { if (!n) return [0, 1]; const z = 1.96, p = k / n, d = 1 + (z * z) / n, m = p + (z * z) / (2 * n), s = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n)); return [Math.max(0, (m - s) / d), Math.min(1, (m + s) / d)]; }
await runCli(import.meta.url, HELP, { cmd: 'str', runs: 'num', save: 'str', against: 'str', only: 'str', jobs: 'num', timeout: 'num', example: 'bool' }, async (o) => {
  if (o.example) return { text: JSON.stringify(EXAMPLE, null, 2) }; let S; try { S = JSON.parse(readText(o._[0])); } catch (e) { if (e instanceof Usage) throw e; throw new Usage(`The case file is not valid JSON: ${e.message}`); } const dir = o._[0] && o._[0] !== '-' ? path.dirname(o._[0]) : '.', cmd = o.cmd || S.command, runs = Math.max(1, o.runs || S.runs || 1), ms = (o.timeout || 120) * 1000; if (!cmd) throw new Usage('Say which command answers the prompt, with --cmd or "command" in the file'); const T0 = S.promptFile ? readText(path.join(dir, S.promptFile)) : S.prompt, cases = (S.cases || []).filter((c) => !o.only || c.name.toLowerCase().includes(o.only.toLowerCase())); if (!cases.length) throw new Usage('No cases to run'); let base = null; if (o.against) base = JSON.parse(readText(o.against));
  const work = cases.flatMap((c, i) => Array.from({ length: runs }, (_, r) => ({ i, r, input: fill(c.prompt ?? T0 ?? '', c.vars) }))), res = cases.map((c) => ({ name: c.name, runs: [] })); if (work.some((w) => !w.input.trim())) throw new Usage('A case has no prompt'); let k = 0; await Promise.all(Array.from({ length: Math.min(o.jobs || 4, work.length) }, async () => { while (k < work.length) { const w = work[k++], t = Date.now(), a = await exec(cmd, w.input, ms), E = a.code === 0 ? (await Promise.all((cases[w.i].checks || []).map((c) => check(c, a.out, ms)))).flat() : [a.code === null ? `took over ${ms / 1000}s` : `the command exited with ${a.code}${a.err.trim() ? `: ${a.err.trim().split('\n').pop().slice(0, 120)}` : ''}`]; res[w.i].runs[w.r] = { pass: !E.length, why: E, output: a.out, ms: Date.now() - t }; } }));
  const T = [], R = res.map((c) => ({ ...c, passed: c.runs.filter((x) => x.pass).length })); let fail = 0, worse = 0; for (const c of R) { const n = c.runs.length, st = c.passed === n ? 'PASS' : c.passed ? 'FLAKY' : 'FAIL', old = base?.results?.find((b) => b.name === c.name); if (st !== 'PASS') fail++; let note = ''; if (old) { const po = old.passed / old.runs.length, pn = c.passed / n; if (pn < po) { worse++; note = `  worse than before (${old.passed} of ${old.runs.length})${range(c.passed, n)[1] >= range(old.passed, old.runs.length)[0] ? ', could be chance: use more --runs' : ''}`; } else if (pn > po) note = `  better than before (${old.passed} of ${old.runs.length})`; } T.push(`${st.padEnd(5)} ${c.name}${n > 1 ? `  ${c.passed} of ${n}` : ''}${note}`); if (st !== 'PASS') { const seen = new Map(); for (const x of c.runs) for (const w of x.why) seen.set(w, (seen.get(w) || 0) + 1); for (const [w, q] of [...seen].slice(0, 5)) T.push(`        ${w}${n > 1 ? `  (${q}x)` : ''}`); const ex = c.runs.find((x) => !x.pass); if (ex.output.trim()) T.push(`        got: ${ex.output.trim().replace(/\s+/g, ' ').slice(0, 110)}`); } }
  const json = { command: cmd, when: new Date().toISOString(), results: R }; if (o.save) fs.writeFileSync(o.save, JSON.stringify(json, null, 2)); T.push('', `${R.length - fail} of ${plural(R.length, 'case')} passed${runs > 1 ? `, ${runs} runs each` : ''}.${base ? ` ${worse ? `${worse} got worse.` : 'Nothing got worse.'}` : ''}${o.save ? ` Saved to ${o.save}.` : ''}`); return { text: T.join('\n'), json, code: base ? (worse ? 1 : 0) : fail ? 1 : 0 };
});
