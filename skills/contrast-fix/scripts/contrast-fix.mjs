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

// #region css
/** Small CSS reader: flat list of rules with line numbers and the at-rules around them. Handles nesting. */
function parseCss(src) {
  const s = src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')), rules = [], stack = []; let line = 1, buf = '', bl = 1, q = '', depth = 0;
  const flush = () => { const t = buf.trim(), l = bl; buf = ''; if (!t || !stack.length) return; const i = t.indexOf(':'); if (i < 1) return; const r = [...stack].reverse().find((x) => x.rule); if (r) r.rule.decls.push({ prop: t.slice(0, i).trim().toLowerCase(), value: t.slice(i + 1).trim().replace(/\s*!important$/i, ''), line: l, important: /!important$/i.test(t) }); };
  for (let i = 0; i < s.length; i++) {
    const c = s[i]; if (!buf.trim() && /\S/.test(c)) bl = line; if (c === '\n') line++;
    if (q) { buf += c; if (c === '\\') buf += s[++i] ?? ''; else if (c === q) q = ''; continue; }
    if (c === '"' || c === "'") { q = c; buf += c; continue; }
    if (c === '(') depth++; if (c === ')') depth = Math.max(0, depth - 1);
    if (depth) { buf += c; continue; }
    if (c === '{') {
      const sel = buf.trim().replace(/\s+/g, ' '); buf = ''; const at = stack.filter((x) => x.at).map((x) => x.at);
      if (sel.startsWith('@') && !/^@(font-face|page|property)/.test(sel)) stack.push({ at: sel });
      else { const up = [...stack].reverse().find((x) => x.rule); const full = up ? (sel.includes('&') ? sel.replace(/&/g, up.rule.selector) : `${up.rule.selector} ${sel}`) : sel; const rule = { selector: full, line: bl, at, decls: [] }; rules.push(rule); stack.push({ rule }); }
    } else if (c === '}') { flush(); stack.pop(); } else if (c === ';') flush(); else buf += c;
  }
  return rules;
}
// #endregion css

// #region color
const NAMED = 'aliceblue:f0f8ff,antiquewhite:faebd7,aqua:0ff,aquamarine:7fffd4,azure:f0ffff,beige:f5f5dc,bisque:ffe4c4,black:000,blanchedalmond:ffebcd,blue:00f,blueviolet:8a2be2,brown:a52a2a,burlywood:deb887,cadetblue:5f9ea0,chartreuse:7fff00,chocolate:d2691e,coral:ff7f50,cornflowerblue:6495ed,cornsilk:fff8dc,crimson:dc143c,cyan:0ff,darkblue:00008b,darkcyan:008b8b,darkgoldenrod:b8860b,darkgray:a9a9a9,darkgreen:006400,darkgrey:a9a9a9,darkkhaki:bdb76b,darkmagenta:8b008b,darkolivegreen:556b2f,darkorange:ff8c00,darkorchid:9932cc,darkred:8b0000,darksalmon:e9967a,darkseagreen:8fbc8f,darkslateblue:483d8b,darkslategray:2f4f4f,darkslategrey:2f4f4f,darkturquoise:00ced1,darkviolet:9400d3,deeppink:ff1493,deepskyblue:00bfff,dimgray:696969,dimgrey:696969,dodgerblue:1e90ff,firebrick:b22222,floralwhite:fffaf0,forestgreen:228b22,fuchsia:f0f,gainsboro:dcdcdc,ghostwhite:f8f8ff,gold:ffd700,goldenrod:daa520,gray:808080,green:008000,greenyellow:adff2f,grey:808080,honeydew:f0fff0,hotpink:ff69b4,indianred:cd5c5c,indigo:4b0082,ivory:fffff0,khaki:f0e68c,lavender:e6e6fa,lavenderblush:fff0f5,lawngreen:7cfc00,lemonchiffon:fffacd,lightblue:add8e6,lightcoral:f08080,lightcyan:e0ffff,lightgray:d3d3d3,lightgreen:90ee90,lightgrey:d3d3d3,lightpink:ffb6c1,lightsalmon:ffa07a,lightseagreen:20b2aa,lightskyblue:87cefa,lightslategray:789,lightslategrey:789,lightsteelblue:b0c4de,lightyellow:ffffe0,lime:0f0,limegreen:32cd32,linen:faf0e6,magenta:f0f,maroon:800000,mediumaquamarine:66cdaa,mediumblue:0000cd,mediumorchid:ba55d3,mediumpurple:9370db,mediumseagreen:3cb371,mediumslateblue:7b68ee,mediumspringgreen:00fa9a,mediumturquoise:48d1cc,mediumvioletred:c71585,midnightblue:191970,mintcream:f5fffa,mistyrose:ffe4e1,moccasin:ffe4b5,navajowhite:ffdead,navy:000080,oldlace:fdf5e6,olive:808000,olivedrab:6b8e23,orange:ffa500,orangered:ff4500,orchid:da70d6,palegoldenrod:eee8aa,palegreen:98fb98,paleturquoise:afeeee,palevioletred:db7093,papayawhip:ffefd5,peachpuff:ffdab9,peru:cd853f,pink:ffc0cb,plum:dda0dd,powderblue:b0e0e6,purple:800080,rebeccapurple:639,red:f00,rosybrown:bc8f8f,royalblue:4169e1,saddlebrown:8b4513,salmon:fa8072,sandybrown:f4a460,seagreen:2e8b57,seashell:fff5ee,sienna:a0522d,silver:c0c0c0,skyblue:87ceeb,slateblue:6a5acd,slategray:708090,slategrey:708090,snow:fffafa,springgreen:00ff7f,steelblue:4682b4,tan:d2b48c,teal:008080,thistle:d8bfd8,tomato:ff6347,turquoise:40e0d0,violet:ee82ee,wheat:f5deb3,white:fff,whitesmoke:f5f5f5,yellow:ff0,yellowgreen:9acd32';
const NAMES = new Map(NAMED.split(',').map((x) => x.split(':')));
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), gam = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
function toOklch([r, g, b]) {
  const [R, G, B] = [lin(r), lin(g), lin(b)], l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s; return [L, Math.hypot(a, bb), ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360];
}
function rawRgb([L, C, h]) {
  const a = C * Math.cos((h * Math.PI) / 180), b = C * Math.sin((h * Math.PI) / 180), l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => (v < 0 ? -gam(-v) : gam(v)));
}
/** OKLCH to sRGB 0..1, lowering chroma until the colour fits the screen gamut. */
function fromOklch([L, C, h]) {
  L = Math.min(1, Math.max(0, L)); const ok = (c) => c.every((v) => v >= -0.0005 && v <= 1.0005); let c = rawRgb([L, C, h]);
  if (!ok(c)) { let lo = 0, hi = C; for (let i = 0; i < 22; i++) { const mid = (lo + hi) / 2; if (ok(rawRgb([L, mid, h]))) lo = mid; else hi = mid; } c = rawRgb([L, lo, h]); } return c.map((v) => Math.min(1, Math.max(0, v)));
}
const toHex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('');
/** Parse a CSS colour to [r, g, b, a] in 0..1, or null. */
function parseColor(str) {
  const s = String(str).trim().toLowerCase(); if (s === 'transparent') return [0, 0, 0, 0]; let h = NAMES.get(s) || (/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.test(s) ? s.slice(1) : null);
  if (h) { if (h.length < 6) h = [...h].map((x) => x + x).join(''); return [0, 2, 4, 6].map((i) => (i < h.length ? parseInt(h.slice(i, i + 2), 16) / 255 : 1)); }
  const m = /^(rgba?|hsla?|oklch|oklab)\(([^()]*)\)$/.exec(s); if (!m) return null; const [main, sl] = m[2].split('/'), p = main.trim().split(/[\s,]+/); if (sl) p.push(sl.trim()); if (p.length < 3) return null;
  const n = (v, pct = 1) => (v === 'none' ? 0 : v.endsWith('%') ? (parseFloat(v) / 100) * pct : parseFloat(v)), a = p[3] === undefined ? 1 : n(p[3]); let c;
  if (m[1].startsWith('rgb')) c = p.slice(0, 3).map((v) => n(v, 255) / 255);
  else if (m[1].startsWith('hsl')) { const H = ((parseFloat(p[0]) % 360) + 360) % 360, S = parseFloat(p[1]) / 100, L = parseFloat(p[2]) / 100, f = (k0) => { const k = (k0 + H / 30) % 12; return L - S * Math.min(L, 1 - L) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; c = [f(0), f(8), f(4)]; }
  else if (m[1] === 'oklch') c = fromOklch([n(p[0]), n(p[1], 0.4), parseFloat(p[2]) || 0]); else { const A = n(p[1], 0.4), B = n(p[2], 0.4); c = fromOklch([n(p[0]), Math.hypot(A, B), (Math.atan2(B, A) * 180) / Math.PI]); }
  return [...c, a].every(Number.isFinite) ? [...c.map((v) => Math.min(1, Math.max(0, v))), Math.min(1, Math.max(0, a))] : null;
}
const over = (f, b) => { const a = f[3] ?? 1; return [0, 1, 2].map((i) => f[i] * a + b[i] * (1 - a)); };
const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// #endregion color

export const HELP = `
contrast-fix: find text and background pairs that fail WCAG contrast, and compute the nearest colour that passes.

  contrast-fix --fg "#8a8f98" --bg "#fff"      check one pair
  contrast-fix src/ styles.css                 check every CSS rule that sets both colours
  contrast-fix src/ --write                    replace failing literal colours in place

  --level AA|AAA    target (default AA: 4.5 for text, 3 for large text)
  --keep fg|bg      which colour must stay as it is (default bg)
  --large           treat the pair as large text
  --page COLOR      colour behind translucent backgrounds (default white)
  --json            machine output
`;
const target = (level, large) => (level === 'AAA' ? (large ? 4.5 : 7) : large ? 3 : 4.5);
/** Nearest colour (same hue, smallest lightness change) that reaches the ratio against other. Null when none does. */
export function nearest(color, other, ratio) {
  const [L, C, h] = toOklch(color); let best = null;
  for (const dir of [-1, 1]) {
    const end = dir < 0 ? 0 : 1; if (contrast(fromOklch([end, C, h]), other) < ratio) continue; let lo = 0, hi = Math.abs(end - L);
    for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (contrast(fromOklch([L + dir * mid, C, h]), other) >= ratio) hi = mid; else lo = mid; }
    for (let d = hi; d <= Math.abs(end - L) + 0.01; d += 0.002) { const hex = toHex(fromOklch([L + dir * d, C, h])); if (contrast(parseColor(hex), other) >= ratio) { if (!best || d < best.d) best = { hex, d }; break; } }
  }
  return best && best.hex;
}
export function checkPair(fg, bg, { level = 'AA', large = false, keep = 'bg', page = [1, 1, 1] } = {}) {
  const b = over(bg, page), f = over(fg, b), need = target(level, large), ratio = contrast(f, b), pass = ratio >= need; const r = { ratio: Math.floor(ratio * 100) / 100, need, pass, fg: toHex(f), bg: toHex(b) };
  if (pass) return r; const lighter = lum(f) > lum(b), moveFg = nearest(f, b, need), moveBg = nearest(b, f, need), flips = moveFg && lum(parseColor(moveFg)) > lum(b) !== lighter;
  // Changing the text is the default. When only a flip from light to dark text would work, moving the background keeps the design.
  r.fixes = keep === 'fg' ? (moveBg ? 'bg' : 'fg') : moveFg && !(flips && moveBg) ? 'fg' : moveBg ? 'bg' : 'fg'; r.fix = r.fixes === 'fg' ? moveFg : moveBg; const alt = r.fixes === 'fg' ? moveBg : moveFg; if (alt && (r.fixes === 'fg' ? lum(f) > lum(parseColor(alt)) === lighter : lum(parseColor(alt)) > lum(b) === lighter)) r.alt = { change: r.fixes === 'fg' ? 'bg' : 'fg', to: alt }; return r;
}
const COLOR_RE = /(#[0-9a-f]{3,8}\b|(?:rgba?|hsla?|oklch|oklab)\([^()]*\)|\b[a-z]{3,20}\b)/gi;
const firstColor = (v) => { for (const m of v.matchAll(COLOR_RE)) { const c = parseColor(m[0]); if (c) return { text: m[0], c }; } return null; };
/** Check every rule that sets text and background together, once per theme that redefines the variables. */
export function checkCss(src, opts = {}) {
  const rules = parseCss(src), themes = new Map([['', new Map()]]), isRoot = (s) => /^(:root|html|:host|@theme)$/.test(s);
  for (const r of rules) { const vars = r.decls.filter((d) => d.prop.startsWith('--')); if (!vars.length) continue; const dark = r.at.find((a) => /prefers-color-scheme/.test(a)), names = r.selector.split(',').map((s) => s.trim()); for (const n of names) { let key = null; if (isRoot(n) && !dark) key = ''; else if (isRoot(n) && dark) key = dark.replace(/^@media\s*/, ''); else if (/^(:root|html|body)?(\[data-[\w-]+(=["']?[\w-]+["']?)?\]|\.(dark|light|theme-[\w-]+))$/.test(n)) key = n; if (key === null) continue; if (!themes.has(key)) themes.set(key, new Map()); for (const d of vars) themes.get(key).set(d.prop, d.value); } }
  const resolve = (v, vars, depth = 0) => (depth > 12 ? v : v.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*((?:[^()]|\([^()]*\))*))?\)/g, (m, n, fb) => { const x = vars.get(n) ?? fb; return x === undefined ? m : resolve(x, vars, depth + 1); })), out = [], seen = new Set();
  for (const [theme, own] of themes) {
    const vars = new Map([...themes.get(''), ...own]);
    for (const r of rules) {
      const last = (...p) => r.decls.filter((d) => p.includes(d.prop)).at(-1), f = last('color'), b = last('background', 'background-color'); if (!f || !b) continue; if (theme && !/var\(/.test(f.value + b.value)) continue;
      const fv = resolve(f.value, vars), bv = resolve(b.value, vars); if (/gradient|url\(/i.test(bv)) continue; const fc = firstColor(fv), bc = firstColor(bv); if (!fc || !bc || bc.c[3] === 0) continue;
      const size = last('font-size'), weight = last('font-weight'), px = size ? parseFloat(size.value) * (/rem|em/.test(size.value) ? 16 : 1) : 0, large = px >= 24 || (px >= 18.66 && (parseInt(weight?.value) >= 700 || weight?.value === 'bold'));
      const res = checkPair(fc.c, bc.c, { ...opts, large: opts.large || large }), key = [r.line, res.fg, res.bg].join(); if (seen.has(key)) continue; seen.add(key);
      const d = res.fixes === 'bg' ? b : f, lit = firstColor(d.value); out.push({ selector: r.selector, theme: theme || 'default', line: d.line, prop: d.prop, literal: lit && !/var\(/.test(d.value) ? lit.text : null, large, ...res });
    }
  }
  return out;
}
const row = (r) => `${r.pass ? 'ok  ' : 'FAIL'} ${r.ratio.toFixed(2)}:1 (needs ${r.need})  ${r.fg} on ${r.bg}${r.fix ? `  ->  ${r.fixes === 'bg' ? 'background' : 'text'} ${r.fix}${r.alt ? ` (or ${r.alt.change === 'bg' ? 'background' : 'text'} ${r.alt.to})` : ''}` : ''}`;
runCli(import.meta.url, HELP, { fg: 'str', bg: 'str', level: 'str', keep: 'str', page: 'str', large: 'bool', write: 'bool' }, (o) => {
  const level = (o.level || 'AA').toUpperCase(); if (!['AA', 'AAA'].includes(level)) throw new Usage('--level is AA or AAA'); const col = (v, n) => { const c = parseColor(v); if (!c) throw new Usage(`Cannot read ${n} colour "${v}"`); return c; }, opts = { level, large: o.large, keep: o.keep || 'bg', page: o.page ? col(o.page, 'page') : [1, 1, 1] };
  if (o.fg || o.bg) { if (!o.fg || !o.bg) throw new Usage('Give both --fg and --bg'); const r = checkPair(col(o.fg, 'text'), col(o.bg, 'background'), opts); return { text: row(r), json: r, code: r.pass ? 0 : 1 }; }
  if (!o._.length) throw new Usage('Give files, or --fg and --bg'); const all = []; let written = 0;
  for (const f of listFiles(o._, ['.css', '.scss', '.html', '.vue', '.svelte'])) {
    const src = readText(f), isCss = /\.s?css$/.test(f), css = isCss ? src : src.replace(/^([\s\S]*?)(<style\b[^>]*>|$)|<\/style>[\s\S]*?(<style\b[^>]*>|$)/gi, (m) => m.replace(/[^\n]/g, ' ')), res = checkCss(css, opts); for (const r of res) all.push({ file: f, ...r });
    if (o.write) { const lines = src.split('\n'); for (const r of res) if (!r.pass && r.literal && r.fix) { const L = lines[r.line - 1], at = L.search(new RegExp(`(^|[\\s;{])${r.prop}\\s*:`)); if (at < 0) continue; const i = L.indexOf(r.literal, at); if (i < 0) continue; lines[r.line - 1] = L.slice(0, i) + r.fix + L.slice(i + r.literal.length); written++; } if (lines.join('\n') !== src) fs.writeFileSync(f, lines.join('\n')); }
  }
  const bad = all.filter((r) => !r.pass), text = [...bad.map((r) => `${r.file}:${r.line}  ${r.selector}${r.theme !== 'default' ? `  [${r.theme}]` : ''}\n  ${row(r)}`), `${plural(all.length, 'pair')} checked, ${bad.length} failing${o.write ? `, ${written} fixed in place` : ''}.`].join('\n'); return { text, json: { checked: all.length, failing: bad, written }, code: bad.length > written ? 1 : 0 };
});
