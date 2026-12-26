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
svg-doctor: check SVG that a model wrote, and fix what can be fixed safely.

  svg-doctor icon.svg                 report problems
  svg-doctor icons/ --write           fix files in place
  svg-doctor icon.svg --fix > out.svg print the fixed file

  --title TEXT      accessible title to add when the file has none
  --prefix TEXT     prefix for ids, so several SVGs can share one page (default: file name)
  --precision N     decimals kept in coordinates (default 2)
  --json            machine output

Finds: markup that does not parse, missing viewBox, duplicate ids, references to ids that do not exist,
shapes drawn fully outside the canvas, shapes that paint nothing, scripts and remote files, missing titles.
`;
const VOID_OK = /^(\?|!)/, NUM = /[+-]?(?:\d*\.\d+|\d+\.?)(?:[eE][+-]?\d+)?/g;
/** Parse XML to a tree with line numbers. Problems go to errs. */
export function parseSvg(src) {
  const errs = [], root = { name: '#root', attrs: {}, kids: [] }, stack = [root]; let i = 0; const lineAt = (p) => src.slice(0, p).split('\n').length;
  while (i < src.length) {
    const lt = src.indexOf('<', i); if (lt < 0) { stack.at(-1).kids.push({ text: src.slice(i) }); break; } if (lt > i) stack.at(-1).kids.push({ text: src.slice(i, lt) });
    if (src.startsWith('<!--', lt)) { const e = src.indexOf('-->', lt); stack.at(-1).kids.push({ comment: src.slice(lt, e < 0 ? undefined : e + 3) }); i = e < 0 ? src.length : e + 3; continue; }
    if (src.startsWith('<![CDATA[', lt)) { const e = src.indexOf(']]>', lt); stack.at(-1).kids.push({ text: src.slice(lt, e < 0 ? undefined : e + 3) }); i = e < 0 ? src.length : e + 3; continue; }
    let j = lt + 1, q = ''; while (j < src.length && (q || src[j] !== '>')) { if (q) { if (src[j] === q) q = ''; } else if (src[j] === '"' || src[j] === "'") q = src[j]; j++; }
    const raw = src.slice(lt + 1, j); i = j + 1; if (j >= src.length) { errs.push({ line: lineAt(lt), code: 'parse', msg: 'A tag is never closed with ">"' }); break; } if (VOID_OK.test(raw)) { stack.at(-1).kids.push({ raw: `<${raw}>` }); continue; }
    if (raw[0] === '/') { const n = raw.slice(1).trim(), at = stack.map((x) => x.name).lastIndexOf(n); if (at < 1) errs.push({ line: lineAt(lt), code: 'parse', msg: `</${n}> closes nothing` }); else { while (stack.length - 1 > at) { const x = stack.pop(); errs.push({ line: x.line, code: 'parse', msg: `<${x.name}> is never closed` }); } stack.pop(); } continue; }
    const m = /^([\w:.-]+)/.exec(raw); if (!m) { errs.push({ line: lineAt(lt), code: 'parse', msg: `Stray "<": write &lt; in text` }); stack.at(-1).kids.push({ text: '&lt;' }); i = lt + 1; continue; } const el = { name: m[1], attrs: {}, kids: [], line: lineAt(lt) }; for (const a of raw.slice(m[1].length).matchAll(/([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) { if (a[1] in el.attrs) errs.push({ line: el.line, code: 'parse', msg: `<${el.name}> sets ${a[1]} twice` }); el.attrs[a[1]] = a[3] ?? a[4]; }
    stack.at(-1).kids.push(el); if (!raw.trimEnd().endsWith('/')) stack.push(el);
  }
  while (stack.length > 1) { const x = stack.pop(); errs.push({ line: x.line, code: 'parse', msg: `<${x.name}> is never closed` }); } return { root, errs };
}
const each = (n, f, up = []) => { for (const k of n.kids || []) if (k.name) { f(k, up); each(k, f, [...up, k]); } };
/** Box of a path, from its points and control points. Null when the data does not parse. */
export function pathBox(d) {
  const tok = d.match(/[a-zA-Z]|[+-]?(?:\d*\.\d+|\d+\.?)(?:[eE][+-]?\d+)?/g) || [], n = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 }; let i = 0, c = '', x = 0, y = 0, sx = 0, sy = 0, first = true; const b = [Infinity, Infinity, -Infinity, -Infinity], pt = (X, Y) => { b[0] = Math.min(b[0], X); b[1] = Math.min(b[1], Y); b[2] = Math.max(b[2], X); b[3] = Math.max(b[3], Y); };
  if (/[^a-zA-Z0-9.,+\-\s]/.test(d)) return null;
  while (i < tok.length) {
    if (/[a-zA-Z]/.test(tok[i])) { c = tok[i++]; if (!(c.toLowerCase() in n) || (first && c.toLowerCase() !== 'm')) return null; if (/z/i.test(c)) { x = sx; y = sy; first = false; continue; } } else if (!c || /z/i.test(c)) return null;
    const k = c.toLowerCase(), rel = c === k, a = []; for (let j = 0; j < n[k]; j++) { if (i >= tok.length || /[a-zA-Z]/.test(tok[i])) return null; let t = tok[i++]; if (k === 'a' && (j === 3 || j === 4) && t.length > 1) { tok.splice(i, 0, t.slice(1)); t = t[0]; } a.push(parseFloat(t)); } const X = rel ? x : 0, Y = rel ? y : 0; first = false;
    if (k === 'h') x = a[0] + X; else if (k === 'v') y = a[0] + Y; else if (k === 'a') { const nx = a[5] + X, ny = a[6] + Y; pt(x, y); x = nx; y = ny; } else { for (let j = 0; j < a.length; j += 2) pt(a[j] + X, a[j + 1] + Y); x = a.at(-2) + X; y = a.at(-1) + Y; } pt(x, y); if (k === 'm') { sx = x; sy = y; c = rel ? 'l' : 'L'; }
  }
  return b[0] === Infinity ? null : b;
}
function box(e) { const n = (k, d = 0) => (e.attrs[k] === undefined ? d : /%/.test(e.attrs[k]) ? NaN : parseFloat(e.attrs[k])); switch (e.name) { case 'rect': case 'image': return [n('x'), n('y'), n('x') + n('width'), n('y') + n('height')]; case 'circle': return [n('cx') - n('r'), n('cy') - n('r'), n('cx') + n('r'), n('cy') + n('r')]; case 'ellipse': return [n('cx') - n('rx'), n('cy') - n('ry'), n('cx') + n('rx'), n('cy') + n('ry')]; case 'line': return [Math.min(n('x1'), n('x2')), Math.min(n('y1'), n('y2')), Math.max(n('x1'), n('x2')), Math.max(n('y1'), n('y2'))]; case 'polygon': case 'polyline': { const p = (e.attrs.points || '').match(NUM)?.map(Number) || []; if (p.length < 4 || p.length % 2) return 'bad'; const X = p.filter((_, i) => i % 2 === 0), Y = p.filter((_, i) => i % 2); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; } case 'path': return e.attrs.d === undefined ? 'bad' : pathBox(e.attrs.d) || 'bad'; default: return null; } }
const prop = (e, up, k) => { for (const x of [e, ...[...up].reverse()]) { const m = new RegExp(`(?:^|;)\\s*${k}\\s*:\\s*([^;]+)`).exec(x.attrs.style || ''); if (m) return m[1].trim(); if (x.attrs[k] !== undefined) return x.attrs[k]; } return undefined; };
export function diagnose(src) {
  const { root, errs } = parseSvg(src), out = [...errs], svg = root.kids.find((k) => k.name === 'svg'); if (!svg) return { root, svg: null, issues: [...out, { line: 1, code: 'no-svg', msg: 'There is no <svg> element' }] };
  const say = (e, code, msg, fixable = false) => out.push({ line: e.line, code, msg, ...(fixable ? { fixable } : {}) }), ids = new Map(), refs = [], hasCss = /<style/i.test(src), hasAnim = /<(animate|set)|@keyframes/i.test(src); let vb = (svg.attrs.viewBox || '').match(NUM)?.map(Number);
  if (!svg.attrs.xmlns) say(svg, 'xmlns', 'No xmlns, so the file will not open on its own', true); const w = parseFloat(svg.attrs.width), h = parseFloat(svg.attrs.height); if (!vb || vb.length !== 4) { say(svg, 'viewbox', w && h ? 'No viewBox, so it cannot scale' : 'No viewBox and no size to work one out from', !!(w && h)); vb = w && h ? [0, 0, w, h] : null; }
  if (!svg.kids.some((k) => k.name === 'title') && !svg.attrs['aria-label'] && svg.attrs['aria-hidden'] !== 'true') say(svg, 'title', 'No title, so screen readers cannot name it', true);
  each(root, (e, up) => {
    const A = e.attrs, inDefs = [...up, e].some((x) => /^(defs|symbol|clipPath|mask|pattern|marker|linearGradient|radialGradient|filter)$/.test(x.name)), moved = [...up, e].some((x) => x.attrs.transform || /transform/.test(x.attrs.style || ''));
    if (A.id !== undefined) { if (ids.has(A.id)) say(e, 'dup-id', `id "${A.id}" is used twice (first on line ${ids.get(A.id)})`); else ids.set(A.id, e.line); }
    for (const [k, v] of Object.entries(A)) { for (const m of v.matchAll(/url\(\s*['"]?#([^'")]+)/g)) refs.push([e, m[1]]); if (/^(xlink:)?href$/.test(k)) { if (v[0] === '#') refs.push([e, v.slice(1)]); else if (!v.startsWith('data:') && e.name !== 'a') say(e, 'remote', `Loads ${v.slice(0, 60)}, which most viewers block`); else if (/^\s*javascript:/i.test(v)) say(e, 'script', 'Runs script from a link', true); } if (/^on\w+$/.test(k)) say(e, 'script', `Runs script from ${k}`, true); if (k === 'className') say(e, 'jsx', 'className is JSX; SVG files need class', true); if (/^(strokeWidth|strokeLinecap|strokeLinejoin|fillRule|clipRule|clipPath|stopColor|stopOpacity|fillOpacity|strokeOpacity|strokeDasharray|textAnchor|fontSize|fontFamily|fontWeight)$/.test(k)) say(e, 'jsx', `${k} is JSX; SVG files need ${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}`, true); }
    if (e.name === 'script') say(e, 'script', 'Contains a script', true); if (e.name === 'foreignObject') say(e, 'foreign', 'foreignObject does not show in image tags or design tools'); if (inDefs) return;
    const b = box(e); if (b === 'bad') return say(e, 'bad-data', `<${e.name}> has ${e.name === 'path' ? 'path data' : 'points'} that do not parse`); if (!b) return; if (b.some((v) => !Number.isFinite(v))) return;
    if (vb && !moved && !hasAnim) { const [X, Y, W, H] = vb; if (b[2] < X || b[3] < Y || b[0] > X + W || b[1] > Y + H) say(e, 'offscreen', `<${e.name}> is drawn outside the canvas (${b.map((v) => Math.round(v * 10) / 10).join(', ')})`); }
    if (!hasCss && !hasAnim) { const fill = prop(e, up, 'fill') ?? 'black', stroke = prop(e, up, 'stroke') ?? 'none', sw = parseFloat(prop(e, up, 'stroke-width') ?? '1'), op = parseFloat(prop(e, [], 'opacity') ?? '1'), flat = e.name === 'line' || (e.name !== 'image' && (b[2] === b[0] || b[3] === b[1])); if (e.name !== 'image' && ((fill === 'none' || flat) && (stroke === 'none' || sw === 0) || op === 0)) say(e, 'invisible', `<${e.name}> paints nothing${flat && stroke === 'none' ? ' (a line needs a stroke)' : ''}`); }
  });
  for (const [e, id] of refs) if (!ids.has(id)) say(e, 'missing-ref', `Points at #${id}, which does not exist`); const long = (src.match(/\d\.\d{4,}/g) || []).length; if (long > 3) say(svg, 'precision', `${long} numbers carry four or more decimals`, true);
  return { root, svg, issues: out.sort((a, b) => a.line - b.line) };
}
const escA = (s) => s.replace(/&(?!(?:#\d+|#x[\da-f]+|\w+);)/gi, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const print = (n) => (n.text !== undefined ? n.text : n.raw ?? (n.comment !== undefined ? '' : `<${n.name}${Object.entries(n.attrs).map(([k, v]) => ` ${k}="${escA(v)}"`).join('')}${n.kids.length ? `>${n.kids.map(print).join('')}</${n.name}>` : '/>'}`));
/** Apply the safe fixes. Drawing order, shapes and colours stay as they were. */
export function repair(src, { title, prefix, precision = 2 } = {}) {
  const { root, svg } = diagnose(src); if (!svg) return src; if (prefix) { let old = true, any = false; each(root, (e) => { if (e.attrs.id) { any = true; old &&= e.attrs.id.startsWith(`${prefix}-`); } }); if (any && old) prefix = undefined; } const A = svg.attrs; if (!A.xmlns) svg.attrs = { xmlns: 'http://www.w3.org/2000/svg', ...A }; if (!A.viewBox && parseFloat(A.width) && parseFloat(A.height)) svg.attrs.viewBox = `0 0 ${parseFloat(A.width)} ${parseFloat(A.height)}`;
  const strip = (n) => { n.kids = n.kids.filter((k) => !(k.name && /^(script|metadata|sodipodi:.*|inkscape:.*)$/.test(k.name)) && k.comment === undefined); n.kids.forEach((k) => k.kids && strip(k)); }; strip(svg); const rd = (v) => v.replace(/[+-]?\d*\.\d{3,}(?![\d%])/g, (x, at, all) => { const r = String(Math.round(parseFloat(x) * 10 ** precision) / 10 ** precision); return (/[\d.]/.test(all[at - 1] || '') && !/^[+-]/.test(r) ? ' ' : '') + r; });
  each(root, (e) => { const N = {}; for (let [k, v] of Object.entries(e.attrs)) { if (/^on\w+$/.test(k) || /^(sodipodi|inkscape):|^xmlns:(sodipodi|inkscape|sketch)/.test(k)) continue; if (/href$/.test(k) && /^\s*javascript:/i.test(v)) continue; if (k === 'className') k = 'class'; else if (/^(stroke|fill|clip|stop|text|font)[A-Z]/.test(k) && k !== 'textLength') k = k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()); if (/^(d|points|x|y|x1|x2|y1|y2|cx|cy|r|rx|ry|width|height|transform|stroke-width)$/.test(k)) v = rd(v); if (prefix) { if (k === 'id') v = `${prefix}-${v}`; v = v.replace(/url\(\s*(['"]?)#([^'")]+)/g, (_, q, id) => `url(${q}#${prefix}-${id}`); if (/href$/.test(k) && v[0] === '#') v = `#${prefix}-${v.slice(1)}`; if (/^aria-(labelledby|describedby)$/.test(k)) v = v.split(/\s+/).map((x) => `${prefix}-${x}`).join(' '); } N[k] = v; } e.attrs = N; if (prefix && e.name === 'style') for (const k of e.kids) if (k.text) k.text = k.text.replace(/#([A-Za-z_][\w-]*)(?=[^{}]*\{)/g, `#${prefix}-$1`).replace(/url\(#/g, `url(#${prefix}-`); });
  if (title && !svg.kids.some((k) => k.name === 'title')) { svg.attrs.role = 'img'; svg.kids.unshift({ name: 'title', attrs: {}, kids: [{ text: title.replace(/&/g, '&amp;').replace(/</g, '&lt;') }] }); } return root.kids.map(print).join('').trim() + '\n';
}
runCli(import.meta.url, HELP, { write: 'bool', fix: 'bool', title: 'str', prefix: 'str', precision: 'num' }, (o) => {
  if (!o._.length) throw new Usage('Give an SVG file or folder'); const files = o._[0] === '-' ? ['-'] : listFiles(o._, ['.svg']), res = []; const nice = (f) => path.basename(f, '.svg').replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase());
  for (const f of files) { const src = readText(f), before = diagnose(src).issues; let left = before; if (o.write || o.fix) { if (before.some((i) => i.code === 'parse')) { if (o.fix) throw new Error('The markup does not parse, so it was not changed. Fix the parse errors first.'); } else { const out = repair(src, { title: o.title || (f === '-' ? undefined : nice(f)), prefix: o.prefix ?? (f === '-' ? undefined : path.basename(f, '.svg').replace(/[^\w-]/g, '-').replace(/^(\d)/, 'i$1')), precision: o.precision ?? 2 }); if (o.fix) return { text: out.trimEnd(), code: 0 }; if (f !== '-' && out !== src) fs.writeFileSync(f, out); left = diagnose(out).issues; } } res.push({ file: f, bytes: Buffer.byteLength(src), before: before.length, issues: left }); }
  const total = res.reduce((s, r) => s + r.issues.length, 0), T = res.filter((r) => r.issues.length || r.before).flatMap((r) => [`${r.file}${o.write ? `  (${r.before - r.issues.length} fixed)` : ''}`, ...r.issues.map((i) => `  line ${i.line}  ${i.msg}${i.fixable ? (r.file === '-' && i.code === 'title' ? '  [fixable with --title]' : '  [fixable]') : ''}`)]); T.push(`${plural(files.length, 'file')} checked, ${plural(total, 'problem')}${o.write ? ' left' : ''}.`); return { text: T.join('\n'), json: res, code: total ? 1 : 0 };
});
