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
patch-surgeon: apply the patches that chat models write, including the ones "git apply" refuses.

  patch-surgeon answer.md --root .             show what would change (nothing is written)
  patch-surgeon answer.md --root . --write     apply everything, or nothing if any part fails
  pbpaste | patch-surgeon --write              read the answer from a pipe

  --min N    lowest line similarity accepted for a fuzzy match, 0 to 1 (default 0.9)
  --json     machine output

Understands unified diffs (wrong line numbers and counts are fine) and SEARCH/REPLACE blocks, inside or outside code fences.
`;
const norm = (s) => s.replace(/\s+/g, ' ').trim(), indent = (s) => /^[ \t]*/.exec(s)[0];
/** Pull edits out of a model's answer. Each edit is { file, kind, find: [], put: [] } with lines of text. */
export function extract(text) {
  const L = text.replace(/\r\n/g, '\n').split('\n'), edits = [], pathish = (s) => { const t = s.trim().replace(/^(#+|\/\/|--|\*+|file(name)?:|path:)\s*/i, '').replace(/^[`*"']+|[`*"':]+$/g, '').trim(); return /^[\w@.~+()[\]-][\w@.~+()[\]/ -]*\.[A-Za-z0-9]{1,10}$|^([\w@.-]+\/)*(Dockerfile|Makefile|[\w.-]+)$/.test(t) && !/\s{2,}/.test(t) && t.length < 200 ? t : null; };
  let file = null, del = null, i = 0;
  while (i < L.length) {
    const l = L[i];
    if (/^diff --git /.test(l)) { file = del = null; i++; continue; }
    if (/^--- (?!-)/.test(l) && /^\+\+\+ /.test(L[i + 1] || '')) { const p = (s) => { const v = s.slice(4).replace(/\t.*$/, '').trim().replace(/^"|"$/g, ''); return v === '/dev/null' ? null : v.replace(/^[ab]\//, ''); }; del = p(l); file = p(L[i + 1]); i += 2; if (file === null) { edits.push({ file: del, kind: 'delete', line: i }); while (i < L.length && /^[-@\\ ]/.test(L[i]) && !/^--- /.test(L[i])) i++; } continue; }
    if (/^@@/.test(l) && (file || del)) {
      const h = { file, kind: 'hunk', hint: +(/^@@ -(\d+)/.exec(l)?.[1] || 0), find: [], put: [], ops: [], line: i + 1, isNew: del === null }; i++;
      while (i < L.length) { const x = L[i]; if (/^(@@|diff --git |```|~~~)/.test(x) || (/^--- /.test(x) && /^\+\+\+ /.test(L[i + 1] || ''))) break; if (x[0] === '+') { h.put.push(x.slice(1)); h.ops.push(['+', x.slice(1)]); } else if (x[0] === '-') { h.find.push(x.slice(1)); h.ops.push(['-', x.slice(1)]); } else if (x[0] === ' ' || x === '') { h.find.push(x.slice(1)); h.put.push(x.slice(1)); h.ops.push([' ', x.slice(1)]); } else if (x[0] !== '\\') break; i++; }
      while (h.ops.length && h.ops.at(-1)[0] === ' ' && h.ops.at(-1)[1] === '') { h.ops.pop(); h.find.pop(); h.put.pop(); } edits.push(h); continue;
    }
    if (/^<{5,}\s*(SEARCH|ORIGINAL|HEAD)?/.test(l)) {
      let f = null; for (let k = i - 1; k >= 0 && k >= i - 4; k--) { if (/^\s*(```|~~~)/.test(L[k]) || !L[k].trim()) continue; f = pathish(L[k]); break; } if (f) file = f; const start = i + 1, find = [], put = []; let mode = 0, done = false; i++;
      while (i < L.length) { const x = L[i++]; if (mode === 0 && /^={5,}\s*$/.test(x)) { mode = 1; continue; } if (mode === 1 && /^>{5,}/.test(x)) { done = true; break; } (mode ? put : find).push(x); } edits.push({ file, kind: 'block', find, put, line: start, isNew: !find.some((s) => s.trim()), bad: done ? null : 'the SEARCH block is never closed' }); continue;
    }
    i++;
  }
  return edits;
}
const sim = (a, b) => { if (a === b) return 1; const x = norm(a), y = norm(b); if (x === y) return 0.99; if (!x || !y) return 0; const m = x.length, n = y.length; if (Math.min(m, n) / Math.max(m, n) < 0.4) return 0; let p = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1)); p = c; } return 1 - p[n] / Math.max(m, n); };
/** Find where lines belong. Tries exact text, then loose spacing, then close matches. */
export function locate(src, find, hint = 0, min = 0.9) {
  const n = find.length; if (!n || n > src.length) return { at: -1, how: 'none' }; const near = (c) => [...c].sort((a, b) => Math.abs(a - hint + 1) - Math.abs(b - hint + 1));
  for (const [how, eq] of [['exact', (a, b) => a === b], ['spacing', (a, b) => a.trimEnd() === b.trimEnd()], ['indent', (a, b) => norm(a) === norm(b)]]) { const hits = []; for (let i = 0; i + n <= src.length; i++) { let ok = true; for (let j = 0; j < n && ok; j++) ok = eq(src[i + j], find[j]); if (ok) hits.push(i); } if (hits.length === 1) return { at: hits[0], how }; if (hits.length > 1) { const s = near(hits); if (hint && Math.abs(s[0] - hint + 1) < Math.abs(s[1] - hint + 1)) return { at: s[0], how, note: `${hits.length} places match; used the one nearest line ${hint}` }; return { at: -1, how: 'ambiguous', hits: hits.map((h) => h + 1) }; } }
  const scored = []; for (let i = 0; i + n <= src.length; i++) { let s = 0, w = 0, left = n; for (let j = 0; j < n; j++, left--) { const k = Math.max(1, Math.min(40, find[j].trim().length)); s += sim(src[i + j], find[j]) * k; w += k; } scored.push([s / w, i]); } scored.sort((a, b) => b[0] - a[0]); const [best, second] = scored;
  if (best && best[0] >= min) { if (second && second[0] > best[0] - 0.03) return { at: -1, how: 'ambiguous', hits: [best[1] + 1, second[1] + 1] }; return { at: best[1], how: 'close', score: best[0] }; } return { at: -1, how: 'none', score: best?.[0] ?? 0, near: best ? best[1] + 1 : 0 };
}
function splice(src, e, at, how) {
  const real = src.slice(at, at + e.find.length); let put = e.put; if (e.kind === 'hunk') { let k = 0; put = []; for (const [o, s] of e.ops) { if (o === '+') put.push(s); else { if (o === ' ') put.push(real[k]); k++; } } }
  if (how === 'indent' || how === 'close') {
    // The model's indentation differs from the file's. Learn the mapping from the lines that matched, then apply it to new lines.
    const map = new Map(); e.find.forEach((l, j) => { if (l.trim() && real[j].trim() && !map.has(indent(l))) map.set(indent(l), indent(real[j])); }); const keep = e.kind === 'hunk' ? new Set(e.ops.filter((o) => o[0] === '+').map((o) => o[1])) : null, keys = [...map.keys()].sort((x, y) => y.length - x.length);
    if ([...map].some(([x, y]) => x !== y)) { const deep = keys.find((k) => k.length), unit = deep ? map.get(deep).length / deep.length : 1; put = put.map((l) => { if (!l.trim() || (keep && !keep.has(l))) return l; const I = indent(l), k = keys.find((x) => I.startsWith(x)); if (k === undefined) return l; const rest = I.slice(k.length), ch = map.get(deep ?? k)[0] || ' '; return map.get(k) + (rest ? ch.repeat(Math.round(rest.length * unit)) : '') + l.slice(I.length); }); }
  } return [...src.slice(0, at), ...put, ...src.slice(at + e.find.length)];
}
/** Work out the new content of every file. Nothing is written here. */
export function plan(edits, read, { min = 0.9 } = {}) {
  const files = new Map(), out = []; for (const e of edits) {
    const r = { file: e.file, line: e.line, ok: false }; out.push(r); if (!e.file) { r.why = 'no file name above this block'; continue; } if (e.bad) { r.why = e.bad; continue; } if (/^([/\\]|[A-Za-z]:)/.test(e.file) || e.file.split(/[/\\]/).includes('..')) { r.why = 'the path points outside the project'; continue; }
    if (!files.has(e.file)) { const t = read(e.file); files.set(e.file, { was: t, crlf: t !== null && /\r\n/.test(t), lines: t === null ? null : t.replace(/\r\n/g, '\n').split('\n') }); } const f = files.get(e.file);
    if (e.kind === 'delete') { if (f.lines === null) r.why = 'the file does not exist'; else { f.lines = null; f.gone = true; r.ok = true; r.how = 'delete'; } continue; }
    if (e.isNew && !e.find.some((s) => s.trim())) { if (f.lines !== null && f.lines.join('\n').trimEnd() === e.put.join('\n').trimEnd()) { r.ok = true; r.how = 'already applied'; continue; } if (f.lines !== null && f.lines.join('').trim()) { r.why = 'the patch creates this file, but it already exists'; continue; } f.lines = [...e.put]; if (f.lines.at(-1) !== '') f.lines.push(''); r.ok = true; r.how = 'new file'; continue; }
    if (f.lines === null) { r.why = 'the file does not exist'; continue; } let hit; if (!e.find.length) hit = { at: Math.min(e.hint, f.lines.length), how: 'line number', note: 'no context lines, so it went in by line number' }; else hit = locate(f.lines, e.find, e.hint || 0, min);
    if (hit.at < 0) { const done = e.put.length && locate(f.lines, e.put, e.hint || 0, 0.999); if (done && done.at >= 0) { r.ok = true; r.how = 'already applied'; continue; } r.why = hit.how === 'ambiguous' ? `the text appears more than once (lines ${hit.hits.join(', ')}); add more surrounding lines` : `the text is not in the file; the closest place is line ${hit.near} (${Math.round((hit.score || 0) * 100)}% alike)`; continue; }
    f.lines = splice(f.lines, e, hit.at, hit.how); Object.assign(r, { ok: true, how: hit.how, at: hit.at + 1, note: hit.note, score: hit.score && +hit.score.toFixed(3) });
  }
  return { results: out, files: [...files].map(([file, f]) => ({ file, was: f.was, now: f.lines === null ? null : f.lines.join(f.crlf ? '\r\n' : '\n') })) };
}
await runCli(import.meta.url, HELP, { root: 'str', write: 'bool', min: 'num' }, (o) => {
  const root = path.resolve(o.root || '.'), edits = extract(readText(o._[0])); if (!edits.length) throw new Usage('No diff and no SEARCH/REPLACE block found in the text'); const real = fs.realpathSync(root), safe = (f) => { let p = path.join(root, f); while (!fs.existsSync(p)) p = path.dirname(p); const x = fs.realpathSync(p); return x === real || x.startsWith(real + path.sep); };
  const p = plan(edits, (f) => { const x = path.join(root, f); return fs.existsSync(x) && fs.statSync(x).isFile() ? fs.readFileSync(x, 'utf8') : null; }, { min: o.min ?? 0.9 }); for (const r of p.results) if (r.ok && !safe(r.file)) { r.ok = false; r.why = 'a link in the path leads outside the project'; }
  const bad = p.results.filter((r) => !r.ok), ch = p.files.filter((f) => f.was !== f.now); if (o.write && !bad.length) for (const f of ch) { const x = path.join(root, f.file); if (f.now === null) fs.unlinkSync(x); else { fs.mkdirSync(path.dirname(x), { recursive: true }); fs.writeFileSync(x, f.now); } }
  const T = p.results.map((r) => `${r.ok ? 'ok  ' : 'FAIL'} ${r.file || '(no file)'}${r.at ? `:${r.at}` : ''}  ${r.ok ? r.how + (r.score ? ` match, ${Math.round(r.score * 100)}% alike` : '') + (r.note ? ` (${r.note})` : '') : r.why}`); T.push(bad.length ? `${bad.length} of ${p.results.length} edits cannot be placed, so nothing was written.` : o.write ? `${plural(ch.length, 'file')} written.` : `All ${plural(p.results.length, 'edit')} fit ${plural(ch.length, 'file')}. Add --write to apply.`); return { text: T.join('\n'), json: { applied: !!o.write && !bad.length, results: p.results, files: ch.map((f) => f.file) }, code: bad.length ? 1 : 0 };
});
