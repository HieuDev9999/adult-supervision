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
token-mine: read the colours, spacing, radii, type and shadows a codebase really uses, and turn them into design tokens.

  token-mine src/                         report what is used and what is nearly the same
  token-mine src/ --out tokens.json       write W3C design tokens (DTCG format)
  token-mine src/ --css tokens.css        write CSS custom properties

  --merge N     treat colours closer than N as one (OKLab distance x100, default 2)
  --min N       ignore values used fewer than N times when writing tokens (default 2)
  --json        machine output
`;
const EXT = ['.css', '.scss', '.less', '.html', '.jsx', '.tsx', '.js', '.ts', '.vue', '.svelte', '.astro'];
const lab = (c) => { const [L, C, h] = toOklch(c), r = (h * Math.PI) / 180; return [L, C * Math.cos(r), C * Math.sin(r)]; }, dist = (a, b) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i])) * 100;
const HUES = [[20, 'red'], [45, 'orange'], [75, 'amber'], [115, 'yellow'], [160, 'green'], [200, 'teal'], [235, 'sky'], [275, 'blue'], [305, 'violet'], [345, 'pink'], [361, 'red']];
export function colorName(c) { const [L, C, h] = toOklch(c), step = Math.min(950, Math.max(50, Math.round((1 - L) * 10) * 100)) || 50; return [C < 0.025 ? 'gray' : HUES.find(([d]) => h < d)[1], step]; }
/** Collect raw values with their counts and first locations. */
export function mine(files) {
  const bag = { color: new Map(), space: new Map(), radius: new Map(), size: new Map(), font: new Map(), shadow: new Map() };
  const add = (k, v, f, line) => { const m = bag[k], e = m.get(v) || { value: v, count: 0, at: [] }; e.count++; if (e.at.length < 3) e.at.push(`${f}:${line}`); m.set(v, e); }, px = (v) => { const m = /^(-?[\d.]+)(px|rem)$/.exec(v); return m ? Math.abs(+m[1] * (m[2] === 'rem' ? 16 : 1)) : null; };
  for (const { file, text } of files) text.split('\n').forEach((L, i) => {
    const n = i + 1; if (L.length > 5000) return; let shadowSpan = '';
    for (const m of L.matchAll(/(?:^|[\s;{"'`,(])(?:--[\w-]*shadow[\w-]*|box-shadow|boxShadow)\s*:\s*["'`]?([^;"'`}]+)/g)) if (/\d/.test(m[1])) { add('shadow', m[1].trim().replace(/\s+/g, ' '), file, n); shadowSpan += m[1]; }
    for (const m of L.matchAll(/#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab)\([^()]*\)/g)) { if (shadowSpan.includes(m[0])) continue; if (/(?:url\(|href=["']|id=["'])$/.test(L.slice(0, m.index))) continue; const c = parseColor(m[0]); if (c && c[3] > 0) add('color', toHex(c) + (c[3] < 1 ? Math.round(c[3] * 255).toString(16).padStart(2, '0') : ''), file, n); }
    for (const m of L.matchAll(/(?:^|[\s;{"'`,(])(padding|margin|gap|row-gap|column-gap|rowGap|columnGap|inset|border-radius|borderRadius|font-size|fontSize)[\w-]*\s*:\s*["'`]?([^;"'`}]+)/g)) for (const v of m[2].split(/[\s,]+/)) { const p = px(v); if (p === null || p === 0) continue; add(/adius/.test(m[1]) ? 'radius' : /ont/.test(m[1]) ? 'size' : 'space', p, file, n); }
    for (const m of L.matchAll(/\b(p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap|space-x|space-y|rounded|text)-\[(-?[\d.]+(?:px|rem))\]/g)) add(m[1] === 'rounded' ? 'radius' : m[1] === 'text' ? 'size' : 'space', px(m[2]), file, n);
    for (const m of L.matchAll(/(?:font-family|fontFamily)\s*:\s*(["'`]?)([^;}]+)/g)) { const v = m[2].replace(/["'`]+\s*,?\s*$/, '').split(',')[0].replace(/["'`]/g, '').trim(); if (v && !/^(inherit|var\()/.test(v)) add('font', v, file, n); }
  });
  return Object.fromEntries(Object.entries(bag).map(([k, m]) => [k, [...m.values()].sort((a, b) => b.count - a.count)]));
}
/** Group near-identical colours around the most used one. */
export function cluster(colors, merge = 2) {
  const groups = []; for (const c of colors) { const v = parseColor(c.value), g = groups.find((x) => Math.abs((x.rgb[3] ?? 1) - (v[3] ?? 1)) < 0.02 && dist(x.rgb, v) < merge); if (g) { g.count += c.count; g.also.push(c); } else groups.push({ value: c.value, rgb: v, count: c.count, at: c.at, also: [] }); } return groups.sort((a, b) => b.count - a.count);
}
/** Base unit that explains the most spacing values. */
export function spacingBase(space) { const total = space.reduce((s, x) => s + x.count, 0); if (total < 8) return null; let best = null; for (const u of [8, 6, 5, 4]) { const hit = space.filter((x) => x.value % u === 0).reduce((s, x) => s + x.count, 0) / total; if (!best || hit > best.hit + 0.08) best = { unit: u, hit }; } return best; }
export function toTokens(m, { merge = 2, min = 2 } = {}) {
  const out = {}, put = (k, n, t) => { (out[k] ||= {}); let name = String(n), i = 2; while (out[k][name]) name = `${n}-${i++}`; out[k][name] = t; }, r3 = (v) => Math.round(v * 1000) / 1000;
  for (const g of cluster(m.color, merge)) if (g.count >= min) { const [n, s] = colorName(g.rgb); put('color', `${n}-${s}`, { $type: 'color', $value: { colorSpace: 'srgb', components: g.rgb.slice(0, 3).map(r3), alpha: r3(g.rgb[3] ?? 1), hex: g.value.slice(0, 7) } }); }
  for (const [k, n] of [['space', 'space'], ['radius', 'radius'], ['size', 'font-size']]) for (const x of m[k].filter((v) => v.count >= min).sort((a, b) => a.value - b.value)) put(n, String(x.value).replace('.', '_'), { $type: 'dimension', $value: { value: x.value, unit: 'px' } });
  for (const x of m.font.filter((v) => v.count >= min)) put('font', x.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), { $type: 'fontFamily', $value: x.value }); return out;
}
export function toCss(t) { const L = [':root {']; for (const [k, g] of Object.entries(t)) for (const [n, x] of Object.entries(g)) { const v = x.$value; L.push(`  --${k}-${n}: ${x.$type === 'color' ? (v.alpha < 1 ? `rgb(${v.components.map((c) => Math.round(c * 255)).join(' ')} / ${v.alpha})` : v.hex) : x.$type === 'dimension' ? `${v.value}px` : /[^\w-]/.test(v) ? `"${v}"` : v};`); } return L.concat('}').join('\n') + '\n'; }
runCli(import.meta.url, HELP, { out: 'str', css: 'str', merge: 'num', min: 'num' }, (o) => {
  if (!o._.length) throw new Usage('Give a folder or files'); const files = listFiles(o._, EXT).map((file) => ({ file, text: readText(file) })), m = mine(files), merge = o.merge ?? 2, groups = cluster(m.color, merge), base = spacingBase(m.space), tokens = toTokens(m, { merge, min: o.min ?? 2 });
  if (o.out) fs.writeFileSync(o.out, JSON.stringify(tokens, null, 2) + '\n'); if (o.css) fs.writeFileSync(o.css, toCss(tokens));
  const dup = groups.filter((g) => g.also.length), off = base ? m.space.filter((x) => x.value % base.unit) : [], T = [`${plural(files.length, 'file')} read.`, '', `Colours: ${m.color.length} different, ${groups.length} after merging near-identical ones.`]; for (const g of groups.slice(0, 12)) T.push(`  ${g.value}  x${g.count}${g.also.length ? `  absorbs ${g.also.map((a) => a.value).join(', ')}` : ''}`); if (groups.length > 12) T.push(`  ... ${groups.length - 12} more`);
  if (base) T.push('', `Spacing: ${m.space.length} values. A ${base.unit}px grid explains ${Math.round(base.hit * 100)}% of uses.`, off.length ? `  off the grid: ${off.slice(0, 10).map((x) => `${x.value}px x${x.count} (${x.at[0]})`).join(', ')}` : '  nothing off the grid');
  for (const [k, n] of [['size', 'Font sizes'], ['radius', 'Radii']]) if (m[k].length) T.push('', `${n}: ${[...m[k]].sort((a, b) => a.value - b.value).map((x) => `${x.value}px x${x.count}`).join(', ')}`); if (m.font.length) T.push('', `Fonts: ${m.font.map((x) => `${x.value} x${x.count}`).join(', ')}`); if (m.shadow.length) T.push('', `Shadows: ${m.shadow.length} different`); for (const f of [o.out, o.css]) if (f) T.push('', `Wrote ${f}`);
  return { text: T.join('\n'), json: { files: files.length, ...m, color: groups.map(({ rgb, ...g }) => g), spacingBase: base, tokens }, code: 0, dup };
});
