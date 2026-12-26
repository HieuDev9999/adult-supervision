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
import zlib from 'node:zlib';

export const HELP = `
pixel-diff: compare two screenshots and say in words what changed and where, so a text model can check its own UI work.

  pixel-diff before.png after.png                    list the changed regions
  pixel-diff before.png after.png --out diff.png     also draw them

  --threshold N   how different a pixel must be, 0 to 100 (default 6)
  --max PCT       pass while no more than this share of pixels changed (default 0)
  --ignore LIST   regions to skip, as x:y:w:h, separated by commas
  --json          machine output

Reads 8 and 16 bit PNG files. Also spots content that only moved up or down.
`;
/** Decode a PNG to RGBA bytes. */
export function decodePng(b) {
  if (b.length < 33 || b.readUInt32BE(0) !== 0x89504e47) throw new Usage('Not a PNG file'); let p = 8, H = null, plte = null, trns = null; const idat = [];
  while (p + 8 <= b.length) { const n = b.readUInt32BE(p), t = b.toString('latin1', p + 4, p + 8), d = b.subarray(p + 8, p + 8 + n); if (t === 'IHDR') H = { w: d.readUInt32BE(0), h: d.readUInt32BE(4), bits: d[8], type: d[9], lace: d[12] }; else if (t === 'PLTE') plte = d; else if (t === 'tRNS') trns = d; else if (t === 'IDAT') idat.push(d); else if (t === 'IEND') break; p += n + 12; }
  if (!H) throw new Usage('Damaged PNG file'); if (H.lace) throw new Usage('Interlaced PNG is not supported. Save it without interlacing.'); const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[H.type], bpp = Math.max(1, (ch * H.bits) >> 3), row = Math.ceil((H.w * ch * H.bits) / 8), raw = zlib.inflateSync(Buffer.concat(idat)); if (raw.length < (row + 1) * H.h) throw new Usage('Damaged PNG file: image data is short'); let prev = Buffer.alloc(row); const px = new Uint8Array(H.w * H.h * 4);
  for (let y = 0; y < H.h; y++) {
    const f = raw[y * (row + 1)], cur = Buffer.from(raw.subarray(y * (row + 1) + 1, (y + 1) * (row + 1)));
    for (let i = 0; i < row; i++) { const a = i >= bpp ? cur[i - bpp] : 0, u = prev[i], c = i >= bpp ? prev[i - bpp] : 0; let v = 0; if (f === 1) v = a; else if (f === 2) v = u; else if (f === 3) v = (a + u) >> 1; else if (f === 4) { const q = a + u - c, A = Math.abs(q - a), B = Math.abs(q - u), C = Math.abs(q - c); v = A <= B && A <= C ? a : B <= C ? u : c; } cur[i] = (cur[i] + v) & 255; }
    const s = (x, k) => { const i = x * ch + k; if (H.bits === 8) return cur[i]; if (H.bits === 16) return cur[i * 2]; const sh = 8 - H.bits - ((i * H.bits) % 8), v = (cur[(i * H.bits) >> 3] >> sh) & ((1 << H.bits) - 1); return H.type === 3 ? v : Math.round((v * 255) / ((1 << H.bits) - 1)); };
    for (let x = 0; x < H.w; x++) { const o = (y * H.w + x) * 4; if (H.type === 3) { const i = s(x, 0); px[o] = plte[i * 3]; px[o + 1] = plte[i * 3 + 1]; px[o + 2] = plte[i * 3 + 2]; px[o + 3] = trns && i < trns.length ? trns[i] : 255; } else if (ch < 3) { px[o] = px[o + 1] = px[o + 2] = s(x, 0); px[o + 3] = ch === 2 ? s(x, 1) : 255; } else { px[o] = s(x, 0); px[o + 1] = s(x, 1); px[o + 2] = s(x, 2); px[o + 3] = ch === 4 ? s(x, 3) : 255; } } prev = cur;
  }
  return { w: H.w, h: H.h, px };
}
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }), crc = (b) => { let c = ~0; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
export function encodePng({ w, h, px }) { const chunk = (t, d) => { const a = Buffer.concat([Buffer.from(t, 'latin1'), d]), o = Buffer.alloc(8); o.writeUInt32BE(d.length); o.writeUInt32BE(crc(a), 4); return Buffer.concat([o.subarray(0, 4), a, o.subarray(4)]); }, raw = Buffer.alloc((w * 4 + 1) * h); for (let y = 0; y < h; y++) Buffer.from(px.buffer, px.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1); const H = Buffer.alloc(13); H.writeUInt32BE(w); H.writeUInt32BE(h, 4); H[8] = 8; H[9] = 6; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', H), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]); }
const flat = (p, i) => { const a = p[i + 3] / 255; return [0, 1, 2].map((k) => p[i + k] * a + 255 * (1 - a)); };
const delta = (a, i, b, j) => { if (a[i] === b[j] && a[i + 1] === b[j + 1] && a[i + 2] === b[j + 2] && a[i + 3] === b[j + 3]) return 0; const [r, g, bl] = flat(a, i), [R, G, B] = flat(b, j), rr = r - R, gg = g - G, bb = bl - B, m = (r + R) / 2; return (Math.sqrt((2 + m / 256) * rr * rr + 4 * gg * gg + (2 + (255 - m) / 256) * bb * bb) / 765) * 100; };
/** Changed regions between two images. Cells that touch are joined into one region. */
export function compare(A, B, { threshold = 6, ignore = [], cell = 8, join = 2 } = {}) {
  const w = Math.max(A.w, B.w), h = Math.max(A.h, B.h), cw = Math.ceil(w / cell), chh = Math.ceil(h / cell), cells = new Uint16Array(cw * chh), mask = new Uint8Array(w * h); let changed = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (ignore.some((r) => x >= r[0] && y >= r[1] && x < r[0] + r[2] && y < r[1] + r[3])) continue; const inA = x < A.w && y < A.h, inB = x < B.w && y < B.h; if (inA && inB ? delta(A.px, (y * A.w + x) * 4, B.px, (y * B.w + x) * 4) > threshold : inA !== inB) { changed++; mask[y * w + x] = 1; cells[((y / cell) | 0) * cw + ((x / cell) | 0)]++; } }
  const seen = new Uint8Array(cw * chh), regions = [];
  for (let s = 0; s < cells.length; s++) { if (!cells[s] || seen[s]) continue; const q = [s]; seen[s] = 1; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, n = 0; while (q.length) { const c = q.pop(), cx = c % cw, cy = (c / cw) | 0; n += cells[c]; for (let y = cy * cell; y < Math.min(h, (cy + 1) * cell); y++) for (let x = cx * cell; x < Math.min(w, (cx + 1) * cell); x++) if (mask[y * w + x]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } for (let dy = -join; dy <= join; dy++) for (let dx = -join; dx <= join; dx++) { const X = cx + dx, Y = cy + dy, k = Y * cw + X; if (X >= 0 && Y >= 0 && X < cw && Y < chh && cells[k] && !seen[k]) { seen[k] = 1; q.push(k); } } } regions.push({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, pixels: n }); }
  return { w, h, changed, share: changed / (w * h), mask, regions: regions.sort((a, b) => b.pixels - a.pixels), sizeChanged: A.w !== B.w || A.h !== B.h };
}
/** Look for one vertical offset that explains a run of rows. */
export function shift(A, B) {
  if (A.w !== B.w) return null; const hash = (I) => Array.from({ length: I.h }, (_, y) => { let h = 2166136261, u = true; const o = y * I.w * 4; for (let i = o; i < o + I.w * 4; i++) { h = Math.imul(h ^ I.px[i], 16777619) >>> 0; if (i >= o + 4 && I.px[i] !== I.px[i - 4]) u = false; } return u ? null : h; }), a = hash(A), b = hash(B), where = new Map(); a.forEach((h, y) => { if (h !== null) where.set(h, where.has(h) ? -1 : y); });
  const votes = new Map(); let rows = 0; b.forEach((h, y) => { if (h === null) return; rows++; const f = where.get(h); if (f !== undefined && f >= 0 && f !== y) { const d = y - f, v = votes.get(d) || { n: 0, from: 1e9, to: 0 }; v.n++; v.from = Math.min(v.from, f); v.to = Math.max(v.to, f); votes.set(d, v); } }); const best = [...votes].sort((x, y) => y[1].n - x[1].n)[0]; return best && best[1].n >= 8 && best[1].n > rows * 0.1 ? { dy: best[0], rows: best[1].n, from: best[1].from, to: best[1].to } : null;
}
const place = (r, w, h) => { const cx = (r.x + r.w / 2) / w, cy = (r.y + r.h / 2) / h, v = cy < 0.33 ? 'top' : cy > 0.67 ? 'bottom' : 'middle', z = cx < 0.33 ? 'left' : cx > 0.67 ? 'right' : 'centre'; return r.w > w * 0.8 && r.h > h * 0.8 ? 'whole image' : r.w > w * 0.8 ? `${v}, full width` : `${v} ${z}`; };
const mean = (I, r) => { let n = 0; const s = [0, 0, 0]; for (let y = r.y; y < Math.min(I.h, r.y + r.h); y++) for (let x = r.x; x < Math.min(I.w, r.x + r.w); x++) { const f = flat(I.px, (y * I.w + x) * 4); s[0] += f[0]; s[1] += f[1]; s[2] += f[2]; n++; } return n ? '#' + s.map((v) => Math.round(v / n).toString(16).padStart(2, '0')).join('') : 'nothing'; };
runCli(import.meta.url, HELP, { out: 'str', threshold: 'num', max: 'num', ignore: 'list' }, (o) => {
  if (o._.length !== 2) throw new Usage('Give two PNG files'); const [A, B] = o._.map((f) => { if (!fs.existsSync(f)) throw new Usage(`No such file: ${f}`); return decodePng(fs.readFileSync(f)); }), ignore = (o.ignore || []).map((r) => { const v = r.split(':').map(Number); if (v.length !== 4 || v.some((x) => !Number.isFinite(x))) throw new Usage('--ignore takes x:y:w:h'); return v; }), d = compare(A, B, { threshold: o.threshold ?? 6, ignore }), mv = d.changed ? shift(A, B) : null, pct = d.share * 100;
  if (o.out) { const out = { w: d.w, h: d.h, px: new Uint8Array(d.w * d.h * 4).fill(255) }; for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) { const i = (y * d.w + x) * 4; if (d.mask[y * d.w + x]) out.px.set([230, 20, 60, 255], i); else if (x < B.w && y < B.h) out.px.set(flat(B.px, (y * B.w + x) * 4).map((v) => 200 + v * 0.215), i); } for (const r of d.regions.slice(0, 40)) for (let k = 0; k < 2; k++) { for (let x = r.x; x < r.x + r.w; x++) for (const y of [r.y - 1 - k, r.y + r.h + k]) if (y >= 0 && y < d.h) out.px.set([20, 60, 230, 255], (y * d.w + x) * 4); for (let y = r.y; y < r.y + r.h; y++) for (const x of [r.x - 1 - k, r.x + r.w + k]) if (x >= 0 && x < d.w) out.px.set([20, 60, 230, 255], (y * d.w + x) * 4); } fs.writeFileSync(o.out, encodePng(out)); }
  const T = []; if (d.sizeChanged) T.push(`Size changed from ${A.w}x${A.h} to ${B.w}x${B.h}.`); if (!d.changed) T.push('No visible change.'); else { T.push(`${pct < 0.01 ? 'Under 0.01' : pct.toFixed(2)}% of pixels changed, in ${plural(d.regions.length, 'region')}.`); if (mv) T.push(`Content from y=${mv.from} to y=${mv.to} moved ${mv.dy > 0 ? 'down' : 'up'} by ${Math.abs(mv.dy)}px.`); for (const r of d.regions.slice(0, 12)) T.push(`  ${place(r, d.w, d.h)}: x=${r.x} y=${r.y} ${r.w}x${r.h}, average ${mean(A, r)} -> ${mean(B, r)}`); if (d.regions.length > 12) T.push(`  ... ${d.regions.length - 12} smaller regions`); } if (o.out) T.push(`Wrote ${o.out}`);
  return { text: T.join('\n'), json: { before: [A.w, A.h], after: [B.w, B.h], changedPixels: d.changed, changedPercent: +pct.toFixed(4), moved: mv, regions: d.regions }, code: pct > (o.max ?? 0) ? 1 : 0 };
});
