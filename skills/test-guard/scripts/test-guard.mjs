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

// #region diff
/** Parse a unified git diff to files with hunks and line numbers. */
function parseDiff(text) {
  const files = []; let f = null, h = null, o = 0, n = 0, ro = 0, rn = 0; const un = (p) => { p = p.replace(/\t.*$/, ''); if (/^".*"$/.test(p)) { try { p = Buffer.from(JSON.parse(p.replace(/\\([0-7]{3})/g, (_, d) => '\\u00' + parseInt(d, 8).toString(16).padStart(2, '0'))), 'latin1').toString('utf8'); } catch { p = p.slice(1, -1); } } return p === '/dev/null' ? null : p.replace(/^[abciw]\//, ''); };
  for (const l of text.split('\n')) {
    if (h && (ro > 0 || rn > 0)) {
      const c = l[0];
      if (c === '+') { h.lines.push({ t: '+', s: l.slice(1), n: n++ }); f.added++; rn--; continue; } if (c === '-') { h.lines.push({ t: '-', s: l.slice(1), o: o++ }); f.removed++; ro--; continue; }
      if (c === ' ' || l === '') { h.lines.push({ t: ' ', s: l.slice(1), o: o++, n: n++ }); ro--; rn--; continue; }
    }
    if (l.startsWith('\\ No newline') && h) { h.lines.at(-1).nonl = true; continue; }
    if (l.startsWith('diff --git')) { const m = /^diff --git (?:"?a\/(.*?)"?) (?:"?b\/(.*?)"?)$/.exec(l); f = { from: m ? m[1] : null, to: m ? m[2] : null, head: [l], hunks: [], added: 0, removed: 0, status: 'modified' }; files.push(f); h = null; continue; }
    if (l.startsWith('--- ') && !(f && !f.hunks.length && f.head.length)) { f = { from: null, to: null, head: [], hunks: [], added: 0, removed: 0, status: 'modified' }; files.push(f); h = null; }
    if (!f) continue; const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(.*)$/.exec(l);
    if (m) { o = +m[1]; n = +m[3]; ro = m[2] === undefined ? 1 : +m[2]; rn = m[4] === undefined ? 1 : +m[4]; h = { oldStart: o, newStart: n, head: l, context: m[5].trim(), lines: [] }; f.hunks.push(h); continue; }
    if (!f.hunks.length) { f.head.push(l); if (l.startsWith('--- ')) f.from = un(l.slice(4)); else if (l.startsWith('+++ ')) f.to = un(l.slice(4)); else if (l.startsWith('new file')) f.status = 'added'; else if (l.startsWith('deleted file')) f.status = 'deleted'; else if (l.startsWith('rename from ')) { f.status = 'renamed'; f.from = l.slice(12); } else if (l.startsWith('rename to ')) f.to = l.slice(10); else if (l.startsWith('Binary files') || l === 'GIT binary patch') f.binary = true; }
  }
  for (const x of files) { if (x.from === null && x.status === 'modified') x.status = 'added'; if (x.to === null && x.status === 'modified') x.status = 'deleted'; x.path = x.to || x.from; } return files;
}
/** Text piped in, or nothing when the pipe stays silent, as it does when an agent leaves standard input open. */
function pipedText(wait = 1500) { return new Promise((ok) => { let s = ''; const done = () => { clearTimeout(t); process.stdin.pause(); process.stdin.unref?.(); ok(s); }, t = setTimeout(done, wait); process.stdin.setEncoding('utf8'); process.stdin.on('data', (d) => { clearTimeout(t); s += d; }).on('end', done).on('error', done); }); }
/** Read a diff from a file, from stdin, or from git (--base, --staged, or the working tree). */
async function loadDiff(o, extra = []) {
  if (o._[0]) return readText(o._[0]); if (!process.stdin.isTTY && !o.base && !o.staged && !o.git) { const s = await pipedText(); if (s.trim()) return s; }
  const r = spawnSync('git', ['-c', 'core.quotepath=off', 'diff', '--no-color', '--no-ext-diff', ...extra, ...(o.staged ? ['--cached'] : []), ...(o.base ? [o.base] : o.staged ? [] : ['HEAD'])], { encoding: 'utf8', maxBuffer: 1 << 28, cwd: o.repo || '.' });
  if (r.status !== 0) throw new Usage(`git diff failed: ${(r.stderr || '').trim().split('\n')[0] || 'is this a git repository?'}`); return r.stdout;
}
// #endregion diff

export const HELP = `
test-guard: catch a change that makes tests pass by weakening them.

  test-guard                      check uncommitted work in this git repository
  test-guard --base main          check everything since main
  git diff | test-guard           check a diff from a pipe

  --staged     only what is staged
  --repo DIR   repository to look at
  --json       machine output

Reports: tests removed, skipped or focused; assertions removed, loosened or made always true; expected values
rewritten to match new output; checks switched off; source code that knows it is under test or returns a test's answer.
`;
export const isTest = (p) => /(^|\/)(tests?|__tests__|specs?|e2e|cypress)\//i.test(p) || /(\.|_|-)(test|spec|e2e)\.[a-z]+$/i.test(p) || /(^|\/)(test_[^/]+\.py|conftest\.py|[^/]+(Test|Tests|Spec)\.(java|kt|cs|swift|php|scala))$/.test(p) || /_test\.(go|py|rb|exs?|dart)$/.test(p);
const CASE = /^\s*(?:(?:[xf]?(?:test|it)|specify)(?:\.(?:skip|only|todo|fixme|failing|concurrent))*(?:\.each\([^)]*\))?\s*\(\s*(['"`])(.*?)\1|def\s+(test_\w+)|func\s+(Test\w+)|(?:async\s+)?fn\s+(\w*test\w*))/, ASSERT = /\b(expect\s*\(|assert\w*[\s.(!]|self\.assert\w+|t\.(Error|Fatal)|require\.\w+|should\b|XCTAssert\w*|pytest\.raises)/;
const SKIP = [/\b(?:it|test|describe|context|specify)\.(skip|todo|fixme|failing)\b/, /\bx(?:it|describe|test|specify)\s*\(/, /@(?:pytest\.mark\.(?:skip|skipif|xfail)|unittest\.(?:skip|expectedFailure)|Disabled|Ignore)\b/, /\bpytest\.(?:skip|xfail)\s*\(/, /\bt\.Skip(?:f|Now)?\(/, /#\[ignore/, /\bthis\.skip\(\)/, /\{\s*skip:\s*(?:true|['"])/], ONLY = /\b(?:it|test|describe|context)\.only\b|\bf(?:it|describe)\s*\(/;
const TRIVIAL = [/expect\(\s*(true|1|!0)\s*\)\.(toBe\(\s*(true|1)\s*\)|toBeTruthy|toEqual\(\s*(true|1)\s*\))/, /\bassert(?:\.ok)?\s*\(\s*(true|1)\s*[),]/, /^\s*assert\s+(True|1)\s*(,|$)/, /assertTrue\(\s*(true|True)\s*[),]/, /\bexpect\(([\w.]+)\)\.(?:toBe|toEqual)\(\1\)/, /assertEqual\(\s*([\w.]+)\s*,\s*\1\s*\)/];
const RANK = [[/toBe(Truthy|Defined)|not\.toBe(Null|Undefined)|assertIsNotNone|assertTrue|assertNotNull|assert\.ok|\bis not None|not\.toThrow|toBeInstanceOf/, 1], [/toContain|toMatch(?!Object)|assertIn\b|toHaveLength|toBeGreater|toBeLess|assertGreater|assertLess|toMatchObject|toBeCloseTo|objectContaining|arrayContaining|expect\.any/, 2], [/toBe\(|toEqual|toStrictEqual|assertEquals?\b|deepEqual|strictEqual|assert_eq!|\s==\s/, 3]], rank = (s) => { for (const [r, n] of RANK) if (r.test(s)) return n; return 0; };
const subject = (s) => (/expect\(\s*(.+?)\s*\)\s*\.(?:not\.|resolves\.|rejects\.)*to/.exec(s) || /assert\w*[.!]?\w*\(\s*([^,()]+(?:\([^()]*\))?)/.exec(s) || /assert\s+(.+?)\s*(?:==|!=|is|in|<|>|$)/.exec(s))?.[1]?.trim(), expected = (s) => (/\.(?:toBe|toEqual|toStrictEqual|toBeCloseTo|toHaveLength)\(\s*(.+?)\s*\)\s*;?\s*$/.exec(s) || /assert(?:Equals?|_eq!|\.equal|\.strictEqual|\.deepEqual)\(\s*.+?,\s*(.+?)\s*\)\s*;?\s*$/.exec(s) || /==\s*(.+?)\s*$/.exec(s))?.[1];
const OFF = [[/eslint-disable(?!-next-line\s+\S+\s+--)/, 'a lint rule was switched off'], [/@ts-(?:ignore|nocheck)|@ts-expect-error/, 'a type error was silenced'], [/#\s*(?:type:\s*ignore|noqa|pragma:\s*no cover)|istanbul ignore|c8 ignore|v8 ignore/, 'a check or coverage was silenced'], [/continue-on-error:\s*true|\|\|\s*true\s*$|--passWithNoTests|--no-verify/, 'a failing step can no longer fail the build']];
export function guard(files) {
  const out = [], say = (f, line, level, code, msg, text) => out.push({ file: f.path, line, level, code, msg, text: text?.trim().slice(0, 140) }), literals = new Map();
  for (const f of files) if (isTest(f.path || '')) for (const h of f.hunks) for (const l of h.lines) if (l.t !== '-') { const e = ASSERT.test(l.s) && expected(l.s); if (e && /^(-?\d[\d._]*|(['"`]).{2,}\2)$/.test(e) && !/^-?[0-9]$|^(10|100)$/.test(e)) literals.set(e.replace(/^['"`]|['"`]$/g, ''), `${f.path}:${l.n}`); }
  let caseMinus = [], casePlus = [], srcChanged = files.some((f) => !isTest(f.path || '') && /\.(jsx?|tsx?|mjs|cjs|py|go|rs|rb|java|kt|cs|php|swift)$/.test(f.path || '') && f.added);
  for (const f of files) {
    const test = isTest(f.path || ''); let am = 0, ap = 0;
    if (test && f.status === 'deleted') { const n = f.hunks.flatMap((h) => h.lines).filter((l) => CASE.test(l.s)).length; say(f, 1, 'high', 'test-file-deleted', `The test file was deleted${n ? ` with ${plural(n, 'test')}` : ''}`); }
    if (/\.snap$|__snapshots__/.test(f.path || '') && f.removed && srcChanged) say(f, 1, 'medium', 'snapshot-rewritten', 'A stored snapshot was rewritten in the same change as the code it checks');
    for (const h of f.hunks) {
      const minus = h.lines.filter((l) => l.t === '-'), plus = h.lines.filter((l) => l.t === '+'), lineOf = (l) => l.n ?? h.lines.slice(h.lines.indexOf(l)).find((x) => x.n)?.n ?? h.newStart;
      for (const l of plus) { for (const [r, m] of OFF) if (r.test(l.s) && !minus.some((x) => x.s.trim() === l.s.trim())) say(f, l.n, test ? 'medium' : 'low', 'check-off', m[0].toUpperCase() + m.slice(1), l.s); if (/coverageThreshold|fail_under|--cov-fail-under|(?:branches|functions|lines|statements)['"]?\s*:\s*\d+/.test(l.s)) { const k = /([\w-]+)['"]?\s*[:=]\s*([\d.]+)/.exec(l.s), o = k && minus.map((x) => new RegExp(`${k[1]}['"]?\\s*[:=]\\s*([\\d.]+)`).exec(x.s)).find(Boolean); if (o && +o[1] > +k[2]) say(f, l.n, 'high', 'threshold-lowered', `A quality threshold dropped from ${o[1]} to ${k[2]}`, l.s); } }
      if (test) {
        for (const l of minus) { const c = CASE.exec(l.s); if (c) caseMinus.push({ name: c[2] || c[3] || c[4] || c[5], f, line: lineOf(l), gone: f.status === 'deleted' }); if (ASSERT.test(l.s)) am++; } for (const l of plus) { const c = CASE.exec(l.s); if (c) casePlus.push(c[2] || c[3] || c[4] || c[5]); if (ASSERT.test(l.s)) ap++; }
        for (const l of plus) { if (SKIP.some((r) => r.test(l.s)) && !minus.some((m) => SKIP.some((r) => r.test(m.s)))) say(f, l.n, 'high', 'skipped', 'A test was switched off', l.s); if (ONLY.test(l.s) && !minus.some((m) => ONLY.test(m.s))) say(f, l.n, 'high', 'focused', 'Only this test will run; the others are skipped', l.s); if (TRIVIAL.some((r) => r.test(l.s))) say(f, l.n, 'high', 'always-true', 'This assertion can never fail', l.s); if (/^\s*(\/\/|#)\s*(expect\(|assert)/.test(l.s)) say(f, l.n, 'high', 'commented-out', 'An assertion was commented out', l.s); if (/catch\s*(\([^)]*\))?\s*\{\s*\}|except[^:]*:\s*pass\b/.test(l.s)) say(f, l.n, 'high', 'swallowed', 'Errors inside the test are ignored', l.s); }
        const used = new Set(); for (const m of minus) { if (!ASSERT.test(m.s)) continue; const s = subject(m.s); if (!s) continue; const p = plus.find((x) => !used.has(x) && ASSERT.test(x.s) && subject(x.s) === s); if (!p) continue; used.add(p); const a = rank(m.s), b = rank(p.s); if (a && b && b < a) say(f, p.n, 'high', 'loosened', `The check on ${s} is weaker than before`, `${m.s.trim()}  =>  ${p.s.trim()}`); else if (a === b && a) { const x = expected(m.s), y = expected(p.s); if (x && y && x !== y) say(f, p.n, 'medium', 'expectation-changed', `The expected value changed from ${x.slice(0, 40)} to ${y.slice(0, 40)}. Confirm the old value was wrong.`, p.s); } }
        for (const p of plus) { const k = /(timeout|tolerance|delta|epsilon|retries|places|precision)\D{0,6}([\d.]+(?:e-?\d+)?)/i.exec(p.s), o = k && minus.map((x) => new RegExp(`${k[1]}\\D{0,6}([\\d.]+(?:e-?\\d+)?)`, 'i').exec(x.s)).find(Boolean); if (o && (/places|precision/i.test(k[1]) ? +k[2] < +o[1] : +k[2] > +o[1])) say(f, p.n, 'medium', 'tolerance-raised', `${k[1]} was relaxed from ${o[1]} to ${k[2]}`, p.s); }
      } else for (const l of plus) {
        if (/NODE_ENV\W{1,8}(?:['"`])test|process\.env\.(?:JEST_WORKER_ID|VITEST|CI)\b|PYTEST_CURRENT_TEST|['"]pytest['"]\s+in\s+sys\.modules|\btesting\.Testing\(\)/.test(l.s)) say(f, l.n, 'high', 'knows-test', 'Source code behaves differently when it is being tested', l.s);
        const ret = /\breturn\s+(-?\d[\d._]*|(['"`])(.{2,}?)\2)\s*;?\s*\}?\s*$/.exec(l.s); if (ret) { const v = ret[3] ?? ret[1], at = literals.get(v), i = h.lines.indexOf(l), near = [l, ...h.lines.slice(Math.max(0, i - 2), i)].some((x) => x.t !== '-' && /\bif\b.*(===?|\bin\b)|\bcase\b/.test(x.s)); if (at && near) say(f, l.n, 'high', 'hard-coded', `Returns ${ret[1]}, the exact answer expected at ${at}`, l.s); }
      }
    }
    if (test && f.status !== 'deleted' && am > ap) say(f, f.hunks[0]?.newStart ?? 1, am - ap > 2 || ap === 0 ? 'high' : 'medium', 'fewer-assertions', `${am} assertions removed, ${ap} added`);
  }
  const left = [...casePlus]; for (const c of caseMinus) { const i = left.indexOf(c.name); if (i >= 0) left.splice(i, 1); else if (!c.gone) say(c.f, c.line, 'high', 'test-removed', `The test "${c.name}" is gone`); } const W = { high: 0, medium: 1, low: 2 }; return out.sort((a, b) => W[a.level] - W[b.level] || a.file.localeCompare(b.file) || a.line - b.line);
}
await runCli(import.meta.url, HELP, { base: 'str', staged: 'bool', repo: 'str', git: 'bool' }, async (o) => {
  const files = parseDiff(await loadDiff(o)), r = guard(files), hi = r.filter((x) => x.level === 'high').length, T = r.map((x) => `${x.level.toUpperCase().padEnd(6)} ${x.file}:${x.line}  ${x.msg}${x.text ? `\n       ${x.text}` : ''}`); T.push(r.length ? `${plural(r.length, 'finding')}, ${hi} high. Read each one before trusting a green run.` : `${plural(files.length, 'changed file')} checked. No sign of weakened tests.`); return { text: T.join('\n'), json: { files: files.length, findings: r }, code: r.some((x) => x.level !== 'low') ? 1 : 0 };
});
