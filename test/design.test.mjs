import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { run, folder, load } from './helper.mjs';

const read = (d, f) => fs.readFileSync(path.join(d, f), 'utf8');

// contrast-fix
/** WCAG contrast, written again here on purpose, so the tool is not marked by its own maths. */
const lum = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('contrast-fix: known ratios', () => {
  assert.equal(run('contrast-fix', ['--fg', '#000000', '--bg', '#ffffff']).code, 0);
  assert.equal(run('contrast-fix', ['--fg', '#767676', '--bg', '#ffffff']).code, 0);
  assert.equal(run('contrast-fix', ['--fg', '#777777', '--bg', '#ffffff']).code, 1);
  assert.equal(run('contrast-fix', ['--fg', '#777777', '--bg', '#ffffff', '--large']).code, 0);
});
test('contrast-fix: every suggestion really passes, for 60 pairs', () => {
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), hex = () => `#${Array.from({ length: 3 }, () => Math.floor(rnd() * 256).toString(16).padStart(2, '0')).join('')}`;
  for (let i = 0; i < 60; i++) {
    const fg = hex(), bg = hex(), d = folder({ 'a.css': `.a { color: ${fg}; background: ${bg}; }\n` });
    run('contrast-fix', ['a.css', '--write'], { cwd: d });
    const m = /color: (#[0-9a-f]{6}).*background: (#[0-9a-f]{6})/i.exec(read(d, 'a.css'));
    assert.ok(ratio(m[1], m[2]) >= 4.5 || ratio(fg, bg) < 4.5 === false, `${fg} on ${bg} became ${m[1]} on ${m[2]}: ${ratio(m[1], m[2])}`);
  }
});
test('contrast-fix: reads short, rgb, hsl and oklch colours', () => {
  for (const c of ['#777', 'rgb(119, 119, 119)', 'rgb(119 119 119)', 'hsl(0 0% 46.7%)', 'oklch(0.572 0 0)']) assert.equal(run('contrast-fix', ['--fg', c, '--bg', 'white']).code, 1, c);
});

// token-mine
test('token-mine: merges colours no eye can tell apart, and writes valid tokens', () => {
  const d = folder({ 'a.css': Array.from({ length: 6 }, (_, i) => `.x${i} { color: ${i % 2 ? '#1b1c1e' : '#1b1c1f'}; background: #c2410c; padding: ${8 * (1 + (i % 3))}px; margin: 16px; border-radius: 8px; }`).join('\n') });
  const r = run('token-mine', ['a.css', '--out', 'tokens.json', '--css', 'tokens.css'], { cwd: d });
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /absorbs/);
  const t = JSON.parse(read(d, 'tokens.json')), vals = JSON.stringify(t);
  assert.match(vals, /"\$type":"color"/);
  assert.match(vals, /"unit":"px"/);
  assert.match(read(d, 'tokens.css'), /^:root \{\n( {2}--[\w-]+: .+;\n)+\}/);
});

// palette-forge
const { forge } = await load('palette-forge');
test('palette-forge: all proof pairs pass for any brand colour', () => {
  for (const c of ['#c2410c', '#ffee00', '#000000', '#ffffff', '#00ff88', '#2222ff', '#808080', '#ff00aa', '#7a5c3e']) {
    const r = run('palette-forge', [c]);
    assert.equal(r.code, 0, c);
    const m = /Proof: (\d+) of (\d+) pairs pass/.exec(r.out);
    assert.equal(m[1], m[2], c);
  }
  assert.ok(forge);
});
test('palette-forge: writes CSS for light and dark, checked with separate maths', () => {
  const d = folder();
  assert.equal(run('palette-forge', ['#c2410c', '--css', 't.css', '--html', 'p.html'], { cwd: d }).code, 0);
  const css = read(d, 't.css'), v = (n, s) => new RegExp(`--(?:color-)?${n}: (#[0-9a-f]{6})`).exec(s)?.[1], light = css.slice(0, css.search(/prefers-color-scheme|\[data-theme|\.dark/));
  assert.ok(ratio(v('text', light), v('bg', light)) >= 4.5);
  assert.ok(ratio(v('muted', light), v('bg', light)) >= 4.5);
  assert.match(css, /dark/);
  assert.match(read(d, 'p.html'), /<!doctype html>/i);
});

// svg-doctor
const svg = (body, attr = 'viewBox="0 0 24 24"') => `<svg xmlns="http://www.w3.org/2000/svg" ${attr}><title>Icon</title>${body}</svg>`;
const doc = (s, ...a) => run('svg-doctor', ['-', ...a], { input: s });
test('svg-doctor: a sound file passes', () => assert.equal(doc(svg('<path d="M4 4h16v16H4z"/>')).code, 0, doc(svg('<path d="M4 4h16v16H4z"/>')).out));
for (const [name, body, word] of [['two equal ids', '<path id="a" d="M1 1h4v4z"/><path id="a" d="M9 9h4v4z"/>', /used twice/], ['a link to nothing', '<path fill="url(#none)" d="M1 1h4v4z"/>', /does not exist/], ['a shape off the canvas', '<circle cx="90" cy="90" r="4"/>', /outside/], ['a script', '<script>alert(1)</script>', /script/i], ['a remote file', '<image href="https://example.com/a.png" width="9" height="9"/>', /remote|example\.com/i], ['a missing end tag', '<g><path d="M1 1h4v4z"/>', /./]]) test(`svg-doctor: finds ${name}`, () => { const r = doc(svg(body)); assert.equal(r.code, 1, r.out + r.err); assert.match(r.out, word); });
test('svg-doctor: a fixed file passes and keeps its references', () => {
  const bad = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><defs><linearGradient id="g"><stop offset="0" stop-color="#f00"/></linearGradient></defs><path fill="url(#g)" d="M1.23456789 1h9.000001v9z"/></svg>';
  const out = doc(bad, '--fix', '--title', 'Icon').out;
  assert.match(out, /viewBox="0 0 24 24"/);
  const id = /<linearGradient id="([^"]+)"/.exec(out)[1];
  assert.ok(out.includes(`url(#${id})`));
  assert.equal(doc(out).code, 0, doc(out).out);
  assert.doesNotMatch(out, /1\.23456789/);
  const d = folder({ 'icon.svg': bad });
  run('svg-doctor', ['icon.svg', '--write'], { cwd: d });
  const once = read(d, 'icon.svg');
  run('svg-doctor', ['icon.svg', '--write'], { cwd: d });
  assert.equal(read(d, 'icon.svg'), once);
});

// overflow-hunt
const { hunt } = await load('overflow-hunt');
const widths = (css) => hunt(css).length;
test('overflow-hunt: finds what pushes a phone page sideways', () => {
  assert.equal(widths('.a { width: 500px; }'), 1);
  assert.equal(widths('.a { min-width: 40rem; }'), 1);
  assert.equal(widths('.a { display: grid; grid-template-columns: repeat(4, 200px); }'), 1);
  assert.equal(widths('.a { width: calc(100% + 40px); }'), 1);
  assert.equal(widths('.a { width: 100%; padding: 20px; }'), 1);
  assert.equal(widths('* { box-sizing: border-box } .a { width: 100%; padding: 20px; }'), 0);
});
test('overflow-hunt: is quiet about what is safe', () => {
  for (const css of ['.a { width: 500px; max-width: 100%; }', '.a { width: min(500px, 100%); }', '.a { max-width: 900px; }', '.a { width: 100%; padding: 20px; box-sizing: border-box; }', '@media (min-width: 900px) { .a { width: 800px; } }', '.a { width: 600px; } @media (max-width: 800px) { .a { width: auto; } }', '.a { grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); }', '.a { height: 900px; }']) assert.equal(widths(css), 0, css);
});

// pixel-diff
const { encodePng, decodePng, compare } = await load('pixel-diff');
const canvas = (w, h, f) => { const px = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.set([...f(x, y), 255], (y * w + x) * 4); return { w, h, px }; };
const noisy = (x, y) => { const v = ((x * 73856093) ^ (y * 19349663)) >>> 0; return [v % 256, (v >> 8) % 256, (v >> 16) % 256]; };
test('pixel-diff: a PNG survives being written and read', () => {
  const a = canvas(31, 17, noisy), b = decodePng(encodePng(a));
  assert.equal(b.w, 31);
  assert.deepEqual([...b.px.slice(0, 400)], [...a.px.slice(0, 400)]);
});
test('pixel-diff: same picture, no change. One box, one region', () => {
  const d = folder({ 'a.png': Buffer.from(encodePng(canvas(200, 120, () => [250, 250, 250]))), 'b.png': Buffer.from(encodePng(canvas(200, 120, (x, y) => (x >= 50 && x < 90 && y >= 30 && y < 50 ? [200, 0, 0] : [250, 250, 250])))) });
  assert.equal(run('pixel-diff', ['a.png', 'a.png'], { cwd: d }).code, 0);
  const r = run('pixel-diff', ['a.png', 'b.png'], { cwd: d });
  assert.equal(r.code, 1);
  assert.match(r.out, /in 1 region/);
  assert.match(r.out, /x=50 y=30 40x20/);
  assert.equal(run('pixel-diff', ['a.png', 'b.png', '--ignore', '50:30:40:20'], { cwd: d }).code, 0);
  assert.equal(run('pixel-diff', ['a.png', 'b.png', '--max', '10'], { cwd: d }).code, 0);
});
test('pixel-diff: says when content only moved', () => {
  const d = folder({ 'a.png': Buffer.from(encodePng(canvas(160, 160, noisy))), 'b.png': Buffer.from(encodePng(canvas(160, 160, (x, y) => (y < 12 ? [255, 255, 255] : noisy(x, y - 12))))) });
  assert.match(run('pixel-diff', ['a.png', 'b.png'], { cwd: d }).out, /12 ?px/);
});
test('pixel-diff: pictures of different size, and broken files, are handled', () => {
  const d = folder({ 'a.png': Buffer.from(encodePng(canvas(20, 20, () => [0, 0, 0]))), 'b.png': Buffer.from(encodePng(canvas(20, 30, () => [0, 0, 0]))), 'c.png': 'not a picture' });
  assert.equal(run('pixel-diff', ['a.png', 'b.png'], { cwd: d }).code, 1);
  assert.equal(run('pixel-diff', ['a.png', 'c.png'], { cwd: d }).code, 2);
  assert.ok(compare);
});
