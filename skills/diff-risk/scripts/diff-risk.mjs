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
diff-risk: put a large change in reading order, riskiest first, with the reason for each file.

  diff-risk                      rank uncommitted work
  diff-risk --base main          rank everything since main
  git diff | diff-risk           rank a diff from a pipe

  --top N      how many files to explain (default 10)
  --brief      print only the risky hunks, ready to paste into a review prompt
  --staged     only what is staged
  --json       machine output
`;
const PATHS = [[/(^|[/_.-])(auth|login|session|oauth|jwt|passw|permission|rbac|acl|iam)/i, 22, 'controls who may do what'], [/(^|\/)(accounts?|users?|members?)([/_.-]|$)/i, 8, 'handles accounts'], [/(payment|billing|checkout|invoice|stripe|refund|wallet|ledger|payout)/i, 22, 'handles money'], [/(crypto|encrypt|signature|secret|token)/i, 14, 'handles secrets'], [/(migrat|schema\.(sql|prisma)|alembic)/i, 20, 'changes stored data'], [/(^|\/)(\.github\/workflows|\.gitlab-ci|Dockerfile|docker-compose|terraform|k8s|helm|\.circleci|Jenkinsfile)|\.tf$/i, 16, 'changes how code is built or deployed'], [/(^|\/)(package\.json|pyproject\.toml|requirements.*\.txt|Cargo\.toml|go\.mod|Gemfile|pom\.xml)$/, 10, 'changes dependencies'], [/(middleware|gateway|router|interceptor)/i, 8, 'every request passes through it'], [/\.env/, 20, 'environment file']];
const ADD = [[/\b(?:AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{30,}|xox[abpr]-[\w-]{10,}|sk-[A-Za-z0-9_-]{20,}|AIza[\w-]{30,})\b|-----BEGIN [A-Z ]*PRIVATE KEY/, 45, 'looks like a real secret'], [/(?:password|passwd|secret|api_?key|token)['"]?\s*[:=]\s*['"][^'"\s$<{]{8,}['"]/i, 26, 'a secret written into the code'], [/\beval\s*\(|new Function\s*\(|\bexec\s*\(\s*(?!sql)|child_process|os\.system\(|shell\s*=\s*True|pickle\.loads|yaml\.load\((?!.*Safe)/, 18, 'runs text as code or as a command'], [/(?<!sql)(?<!SQL)`[^`]*\b(?:SELECT\b.*\bFROM|INSERT INTO|UPDATE\b.*\bSET|DELETE FROM)\b[^`]*\$\{|(?:SELECT|INSERT|UPDATE|DELETE)\b[^'"`]*(?:\$\{|['"]\s*\+|%s['"]\s*%|\.format\()|f['"](?:SELECT|INSERT|UPDATE|DELETE)\b.*\{/i, 22, 'builds SQL from variables'], [/(?:\.|\b)(?:password|passwd|pin)\s*[!=]==?(?!=)\s*(?!\s*(?:null|undefined|''|""))|[!=]==?\s*(?:\w+\.)*(?:password|passwd)\b/i, 24, 'compares a password as plain text'], [/dangerouslySetInnerHTML|\.innerHTML\s*=|v-html|\|\s*safe\b|mark_safe/, 14, 'puts raw HTML on the page'], [/rejectUnauthorized:\s*false|verify\s*=\s*False|InsecureSkipVerify|NODE_TLS_REJECT/, 24, 'turns off certificate checks'], [/Access-Control-Allow-Origin.*\*|cors\(\s*\)|origin:\s*(?:true|['"]\*)/, 14, 'opens the API to every site'], [/\b(?:DROP|TRUNCATE)\s+(?:TABLE|COLUMN|DATABASE)|DELETE\s+FROM\s+\w+\s*;?\s*['"`]?\s*$|rm\s+-rf|\.deleteMany\(\s*(?:\{\s*\})?\s*\)/i, 26, 'deletes data in bulk'], [/catch\s*(?:\([^)]*\))?\s*\{\s*(?:\/\/.*)?\}|except(?:\s+Exception)?\s*:\s*(?:pass|\.\.\.)\s*$/, 14, 'hides errors'], [/\b(?:chmod\s+777|0o?777)\b/, 14, 'gives everyone write access'], [/setTimeout\(.*\b\d{4,}|time\.sleep\(|\bwhile\s*\(\s*true|while True/, 6, 'waits or loops without an obvious end'], [/\bas any\b|:\s*any\b|@ts-ignore|# type: ignore/, 4, 'switches off type checks'], [/permissions:\s*write-all|contents:\s*write|pull_request_target/, 18, 'widens what CI may do'], [/\b(?:TODO|FIXME|HACK|XXX)\b|not implemented|placeholder/i, 5, 'left unfinished']];
const DEL = [[/\b(?:if|unless|guard|assert|require|raise|throw|validate|sanitize|escape|check\w*|verify\w*|authorize\w*|isAdmin|permission)\b/i, 5, 'removes a check'], [/\b(?:try|catch|except|finally|rollback|transaction|lock|mutex|await)\b/, 4, 'removes error handling or ordering']];
const GEN = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|poetry\.lock|Cargo\.lock|go\.sum|composer\.lock|uv\.lock|Gemfile\.lock)$|\.min\.(js|css)$|\.(map|snap|svg|png|jpe?g|gif|webp|ico|woff2?|pdf)$|(^|\/)(dist|build|generated|__generated__|vendor)\//, DOC = /\.(md|mdx|txt|rst)$|(^|\/)(docs?|LICENSE)/i, TEST = /(^|\/)(tests?|__tests__|spec|e2e)\/|\.(test|spec)\.|(^|\/)test_|_test\./;
export function rank(files) {
  const testNames = files.filter((f) => TEST.test(f.path || '')).map((f) => path.basename(f.path)), out = files.map((f) => {
    const p = f.path || '', why = new Map(), put = (k, n, line) => { const e = why.get(k) || { why: k, points: 0, lines: [] }; e.points = Math.min(n * 2, e.points + (e.points ? n / 3 : n)); if (line && e.lines.length < 6 && !e.lines.includes(line)) e.lines.push(line); why.set(k, e); }; const gen = GEN.test(p) || f.binary, doc = DOC.test(p), test = TEST.test(p); const hunks = f.hunks.map((h) => ({ h, s: 0 }));
    if (!gen) { if (!doc) for (const [r, n, w] of PATHS) if (r.test(p)) put(w, test ? n / 4 : n); f.hunks.forEach((h, i) => { for (const l of h.lines) { const code = l.s.replace(/^\s*(\/\/|#(?!\[)|\*).*$/, ''); if (l.t === '+') for (const [r, n, w] of ADD) if (r.test(/unfinished|types|CI/.test(w) ? l.s : code) && !(h.lines.some((x) => x.t === '-' && x.s.trim() === l.s.trim()))) { const k = doc || test ? (n > 40 ? n : n / 5) : n; put(w, k, l.n); hunks[i].s += k; } if (l.t === '-' && !doc && !test) for (const [r, n, w] of DEL) if (r.test(code) && !h.lines.some((x) => x.t === '+' && x.s.trim() === l.s.trim())) { put(w, n, l.o && h.lines.find((x) => x.n)?.n); hunks[i].s += n; } } });
      const size = f.added + f.removed; if (!doc) { if (size > 400) put(`very large change (${size} lines)`, 14); else if (size > 150) put(`large change (${size} lines)`, 8); if (f.status === 'deleted') put('the file is deleted', 6); const stem = path.basename(p).replace(/\.[^.]+$/, ''); if (!test && f.added > 20 && /\.(jsx?|tsx?|mjs|py|go|rs|rb|java|kt|php|cs|swift)$/.test(p) && !testNames.some((t) => t.includes(stem))) put('no test changed with it', 7); } }
    const reasons = [...why.values()].sort((a, b) => b.points - a.points).map((x) => ({ ...x, points: Math.round(x.points) })), score = Math.min(100, Math.round(reasons.reduce((s, r) => s + r.points, 0) + (gen ? 0 : Math.min(8, (f.added + f.removed) / 40)))); return { file: p, status: f.status, added: f.added, removed: f.removed, score, kind: gen ? 'generated' : doc ? 'docs' : test ? 'test' : 'code', reasons, hunks };
  }); return out.sort((a, b) => b.score - a.score || b.added + b.removed - a.added - a.removed);
}
await runCli(import.meta.url, HELP, { base: 'str', staged: 'bool', repo: 'str', git: 'bool', top: 'num', brief: 'bool' }, async (o) => {
  const r = rank(parseDiff(await loadDiff(o))), top = o.top ?? 10, lines = r.reduce((s, f) => s + f.added + f.removed, 0); if (!r.length) return { text: 'No changes.', json: [] };
  if (o.brief) { const T = ['Review these hunks. They are the riskiest part of a larger change. For each one say what could go wrong, and quote the line.', '']; let kept = 0; for (const f of r.slice(0, top)) { const hs = f.hunks.filter((h) => h.s > 0); if (!hs.length) continue; T.push(`### ${f.file}  (${f.reasons.slice(0, 3).map((x) => x.why).join('; ')})`, '```diff'); for (const { h } of hs) { T.push(h.head, ...h.lines.map((l) => l.t + l.s)); kept += h.lines.filter((l) => l.t !== ' ').length; } T.push('```', ''); } T.push(`${kept} of ${lines} changed lines shown.`); return { text: T.join('\n') }; }
  const T = []; r.slice(0, top).forEach((f, i) => { if (f.score < 4 && i > 0) return; T.push(`${String(f.score).padStart(3)}  ${f.file}  +${f.added} -${f.removed}`); for (const x of f.reasons.slice(0, 4)) T.push(`       ${x.why}${x.lines.length ? ` (line ${x.lines.join(', ')})` : ''}`); }); const skim = r.filter((f) => f.score < 4), gen = r.filter((f) => f.kind === 'generated'), first = r.filter((f) => f.score >= 25); T.push('', `${plural(r.length, 'file')}, ${lines} changed lines. ${first.length ? `Read ${first.slice(0, 5).map((f) => path.basename(f.file)).join(', ')} first.` : 'Nothing stands out as risky.'}${skim.length ? ` ${skim.length} can be skimmed${gen.length ? ` (${gen.length} generated)` : ''}.` : ''}`);
  return { text: T.join('\n'), json: r.map(({ hunks, ...f }) => f) };
});
