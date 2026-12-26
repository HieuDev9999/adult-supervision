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

export const HELP = `
overflow-hunt: find the CSS that will push a page sideways on a phone, without opening a browser.

  overflow-hunt src/                    check at 320, 390 and 768 px
  overflow-hunt app.css --widths 360    check at other widths

  --root N     root font size in px for rem and em (default 16)
  --json       machine output

It works out which media queries apply at each width and judges the value that wins, so a wide rule that a
phone query overrides is not reported.
`;
/** Does an at-rule apply on a screen this wide? Unknown conditions count as yes. */
export function applies(at, w, root = 16) {
  if (/^@media/.test(at)) {
    const q = at.replace(/^@media\s*/, ''), px = (n, u) => +n * (u === 'px' ? 1 : root);
    return q.split(',').some((part) => { if (/\bprint\b/.test(part) && !/not\s+print/.test(part)) return false; let ok = true; for (const m of part.matchAll(/\(\s*(min|max)-width\s*:\s*([\d.]+)(px|r?em)\s*\)/g)) ok &&= m[1] === 'min' ? w >= px(m[2], m[3]) : w <= px(m[2], m[3]); for (const m of part.matchAll(/width\s*(<=|>=|<|>)\s*([\d.]+)(px|r?em)/g)) { const v = px(m[2], m[3]); ok &&= { '<=': w <= v, '>=': w >= v, '<': w < v, '>': w > v }[m[1]]; } for (const m of part.matchAll(/([\d.]+)(px|r?em)\s*(<=|<)\s*width/g)) { const v = px(m[1], m[2]); ok &&= m[3] === '<' ? v < w : v <= w; } return /^\s*not\b/.test(part) ? !ok : ok; });
  }
  return true;
}
/** Length in px at this viewport. Null when it depends on layout. Handles calc, min, max and clamp. */
export function len(v, w, root = 16) {
  v = String(v).trim(); let m = /^(-?[\d.]+)(px|rem|em|vw|dvw|svw|ch)?$/.exec(v); if (m) return +m[1] * ({ px: 1, rem: root, em: root, vw: w / 100, dvw: w / 100, svw: w / 100, ch: root * 0.5 }[m[2]] ?? (+m[1] === 0 ? 0 : NaN)) || (+m[1] === 0 ? 0 : null);
  m = /^(min|max|clamp)\((.*)\)$/s.exec(v); if (m) { const a = splitTop(m[2], ',').map((x) => len(x.trim(), w, root)); if (m[1] === 'min') { const k = a.filter((x) => x !== null); return k.length && k.length === a.length ? Math.min(...k) : null; } if (a.some((x) => x === null)) return m[1] === 'max' ? (a.filter((x) => x !== null).length ? Math.max(...a.filter((x) => x !== null)) : null) : a[0]; return m[1] === 'max' ? Math.max(...a) : Math.max(a[0], Math.min(a[1], a[2])); }
  m = /^calc\(\s*100%\s*([+-])\s*([\d.]+[a-z]*)\s*\)$/.exec(v); if (m) { const x = len(m[2], w, root); return x === null ? null : m[1] === '+' ? w + x : w - x; }
  m = /^calc\((.*)\)$/s.exec(v); if (m) { let s = 0, sign = 1; for (const t of splitTop(m[1].trim(), ' ').filter(Boolean)) { if (t === '+') sign = 1; else if (t === '-') sign = -1; else { const x = len(t, w, root); if (x === null) return null; s += sign * x; } } return s; } return null;
}
function splitTop(s, sep) { const out = []; let d = 0, b = ''; for (const c of s) { if (c === '(' || c === '[') d++; if (c === ')' || c === ']') d--; if (c === sep && !d) { out.push(b); b = ''; } else b += c; } return out.concat(b); }
function minTrack(v, w, root) { let t = 0, n = 0; const tracks = splitTop(v.replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim(), ' ').filter(Boolean); for (const x of tracks) { const r = /^repeat\(\s*([^,]+),(.*)\)$/s.exec(x); if (r) { const c = /^\d+$/.test(r[1].trim()) ? +r[1] : 1, [a, k] = minTrack(r[2].trim(), w, root); t += a * c; n += k * c; continue; } n++; const mm = /^minmax\((.*)\)$/s.exec(x); if (mm) t += len(splitTop(mm[1], ',')[0], w, root) || 0; else if (!/fr$|%$|auto|content/.test(x)) t += len(x, w, root) || 0; } return [t, n]; }
export function hunt(src, widths = [320, 390, 768], root = 16, reset = false) {
  const rules = parseCss(src), vars = new Map(); for (const r of rules) if (/^(:root|html|body)/.test(r.selector) && !r.at.length) for (const d of r.decls) if (d.prop.startsWith('--')) vars.set(d.prop, d.value);
  const res = (v, n = 0) => (n > 9 ? v : v.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*))?\)/g, (m, k, f) => (vars.has(k) ? res(vars.get(k), n + 1) : f ?? m))), found = new Map();
  for (const w of widths) {
    const box = new Map(); for (const r of rules) { if (!r.at.every((a) => applies(a, w, root)) || /^@/.test(r.selector)) continue; for (const sel of splitTop(r.selector, ',').map((s) => s.trim())) { if (!box.has(sel)) box.set(sel, {}); const b = box.get(sel); for (const d of r.decls) if (!b[d.prop]?.important || d.important) b[d.prop] = { v: res(d.value), line: d.line, important: d.important, raw: d.value }; } }
    const say = (sel, d, code, why, fix) => { const k = `${d.line}|${sel}|${code}`; if (!found.has(k)) found.set(k, { line: d.line, selector: sel, code, why, fix, widths: [] }); found.get(k).widths.push(w); };
    for (const [sel, b] of box) {
      if (b.display?.v === 'none' || /::?(before|after)|:hover/.test(sel)) continue; const L = (p) => (b[p] ? len(b[p].v, w, root) : null), side = (p) => { const s = b[p]?.v.split(/\s+/) || [], one = (x) => (x === undefined ? 0 : len(x, w, root) || 0); return (b[`${p}-left`] ? L(`${p}-left`) || 0 : one(s[3] ?? s[1] ?? s[0])) + (b[`${p}-right`] ? L(`${p}-right`) || 0 : one(s[1] ?? s[0])); }, content = b['box-sizing']?.v !== 'border-box' && !reset && !boxAll(box), scrolls = /auto|scroll|hidden|clip/.test((b.overflow?.v || '') + (b['overflow-x']?.v || '')), maxW = L('max-width'), pct = /%$/.test(b['max-width']?.v || '');
      for (const p of ['width', 'min-width']) { let v = L(p); if (v === null) continue; if (p === 'width' && (pct || (maxW !== null && maxW <= w))) continue; const extra = content && p === 'width' ? side('padding') : 0; if (v + extra > w + 0.5 && !(p === 'min-width' && /table|canvas|svg/.test(sel) && scrolls)) { const vw = /(^|[^\d.])100[ds]?vw/.test(b[p].v); say(sel, b[p], 'too-wide', `${p}: ${b[p].raw} is ${Math.round(v + extra)}px${extra ? ` with its padding` : ''} on a ${w}px screen`, vw ? 'use width: 100%' : p === 'width' ? `use max-width: ${b[p].raw}; width: 100%` : `use min-width: min(100%, ${b[p].raw})`); } else if (p === 'width' && /(^|[^\d.])100vw/.test(b[p].v) && !scrolls) say(sel, b[p], 'vw-scrollbar', '100vw includes the scrollbar, so desktop pages gain a sideways scroll', 'use width: 100%'); }
      if (content && b.width?.v === '100%' && !scrolls && !(maxW !== null && maxW + side('padding') <= w) && side('padding') > 0 && !/^inline$/.test(b.display?.v || '') && !/^(input|select|button)\b/.test(sel)) say(sel, b.width, 'padding-past-full', `width: 100% plus ${Math.round(side('padding'))}px of padding is wider than its parent, unless a reset sets border-box`, 'add box-sizing: border-box');
      const g = b['grid-template-columns']; if (g && !scrolls) { const [t, n] = minTrack(g.v, w, root), gapV = (b['column-gap'] || b.gap)?.v.split(/\s+/).at(-1), gap = gapV ? len(gapV, w, root) || 0 : 0, tot = t + gap * Math.max(0, n - 1); if (tot > w + 0.5) say(sel, g, 'grid-too-wide', `the columns need at least ${Math.round(tot)}px on a ${w}px screen`, 'use repeat(auto-fit, minmax(min(100%, 280px), 1fr)), or fewer columns in a phone query'); }
      const ws = b['white-space'], fs2 = L('font-size'); if (ws && /nowrap|^pre$/.test(ws.v) && !scrolls && fs2 && fs2 >= 40) say(sel, ws, 'nowrap-large', `text at ${Math.round(fs2)}px that may not wrap`, 'allow wrapping on phones'); if (fs2 && fs2 > w * 0.2 && !/vw|cq/.test(b['font-size'].v)) say(sel, b['font-size'], 'huge-type', `type at ${Math.round(fs2)}px leaves room for about ${Math.max(1, Math.floor(w / (fs2 * 0.55)))} letters on a ${w}px screen`, `use clamp(${Math.round(w * 0.11)}px, 11vw, ${b['font-size'].raw})`);
      for (const p of ['margin-left', 'margin-right']) { const v = L(p); if (v !== null && v < -24) say(sel, b[p], 'negative-margin', `${p}: ${b[p].raw} reaches past the edge unless the parent has that much padding`, 'check the parent padding at this width'); } if (/^(absolute|fixed)$/.test(b.position?.v || '') && b.left && L('left') !== null && L('width') !== null && L('left') + L('width') > w + 0.5 && L('width') <= w) say(sel, b.left, 'placed-outside', `left plus width is ${Math.round(L('left') + L('width'))}px on a ${w}px screen`, 'place it from the right edge, or use inset with a max-width');
    }
  }
  return [...found.values()].sort((a, b) => a.line - b.line);
}
const boxAll = (box) => ['*', '*, ::before, ::after', '*,*::before,*::after'].some((k) => /border-box/.test(box.get(k)?.['box-sizing']?.v || ''));
runCli(import.meta.url, HELP, { widths: 'list', root: 'num' }, (o) => {
  if (!o._.length) throw new Usage('Give CSS files or a folder'); const widths = (o.widths || ['320', '390', '768']).map(Number); if (widths.some((w) => !(w > 0))) throw new Usage('--widths takes numbers, like 320,390'); const all = [], files = listFiles(o._, ['.css', '.scss', '.html', '.vue', '.svelte']);
  const reset = files.some((f) => /\*[^{}]*\{[^}]*box-sizing:\s*border-box|@tailwind\b|@import\s+['"]tailwindcss|normalize|reset\.css/.test(readText(f)));
  for (const f of files) { const src = readText(f), css = /\.s?css$/.test(f) ? src : src.replace(/^([\s\S]*?)(<style\b[^>]*>|$)|<\/style>[\s\S]*?(<style\b[^>]*>|$)/gi, (m) => m.replace(/[^\n]/g, ' ')); for (const x of hunt(css, widths, o.root ?? 16, reset)) all.push({ file: f, ...x }); }
  return { text: [...all.map((x) => `${x.file}:${x.line}  ${x.selector}\n  ${x.why}\n  at ${x.widths.join(', ')}px. Fix: ${x.fix}`), `${plural(files.length, 'file')} checked at ${widths.join(', ')}px, ${plural(all.length, 'risk')} found.`].join('\n'), json: all, code: all.length ? 1 : 0 };
});
