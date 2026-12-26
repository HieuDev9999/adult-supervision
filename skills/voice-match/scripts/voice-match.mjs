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
voice-match: measure how you write, then check whether a draft sounds like you.

  voice-match learn my-emails/*.txt --out voice.json      build a profile from your own writing
  voice-match guide --voice voice.json                    a short brief to give the model
  voice-match check draft.md --voice voice.json           where the draft leaves your range

  --json      machine output

Works in any language that puts spaces between words. Give it 1500 words or more. The profile holds counts and your
most common words and openings, not your texts, but read it before you share it.
`;
const clean = (s) => s.replace(/^---\n[\s\S]*?\n---\n/, '').replace(/```[\s\S]*?```/g, ' ').replace(/`[^`]*`/g, ' ').replace(/https?:\S+/g, ' ').replace(/^\s*>.*$/gm, '').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"');
const wordsOf = (s) => s.toLowerCase().normalize('NFC').match(/[\p{L}\p{M}]+(?:'[\p{L}]+)*/gu) || [];
export const sentences = (s) => clean(s).split(/\n\s*\n|\n(?=\s*[-*#\d])/).flatMap((p) => p.replace(/^[\s#>*-]+|^\s*\d+\.\s/, '').replace(/\n/g, ' ').split(/(?<=[.!?\u2026]["')\]]*)\s+(?=["'(\[]?[\p{Lu}\d])/u)).map((x) => x.trim()).filter((x) => wordsOf(x).length > 0);
const LEN = 'words in a sentence', SPREAD = 'spread of sentence length', SHORT = 'short sentences (6 words or fewer), %', mean = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1);
/** What is measured: how, the smallest spread that counts, and what to try when a draft has too much or too little. */
const FEATS = {
  [LEN]: [(t) => mean(t.L), 1.5, 'shorter sentences', 'longer sentences'], [SPREAD]: [(t) => { const m = mean(t.L); return Math.sqrt(mean(t.L.map((x) => (x - m) ** 2))); }, 1.5, 'more even sentences', 'a mix of short and long sentences'], [SHORT]: [(t) => (100 * t.L.filter((x) => x <= 6).length) / t.L.length, 6, 'fewer very short sentences', 'some very short sentences'],
  'commas per 100 words': [(t) => t.per(/,/g), 0.8, 'fewer commas', 'more commas'], 'dashes per 100 words': [(t) => t.per(/\u2014|\u2013| - |--/g), 0.15, 'fewer dashes', 'more dashes'], 'colons and semicolons per 100 words': [(t) => t.per(/[:;](?=\s)/g), 0.25, 'fewer colons and semicolons', 'more colons and semicolons'], 'exclamation marks per 100 words': [(t) => t.per(/!/g), 0.2, 'fewer exclamation marks', 'more exclamation marks'], 'questions, % of sentences': [(t) => (100 * t.S.filter((x) => /\?["')]*$/.test(x)).length) / t.S.length, 4, 'fewer questions', 'more questions'], 'brackets per 100 words': [(t) => t.per(/\(/g), 0.2, 'fewer asides in brackets', 'more asides in brackets'],
  'contractions per 100 words': [(t) => t.per(/\b\p{L}+'(?:s|t|re|ve|ll|d|m)\b/giu), 0.6, 'fewer contractions', 'more contractions'], 'letters in a word': [(t) => mean(t.W.map((w) => w.length)), 0.15, 'plainer, shorter words', 'longer words'], 'I and my per 100 words': [(t) => t.per(/\b(i|i'm|i've|i'll|i'd|my|me|mine)\b/gi), 0.6, 'less "I"', 'more "I"'], 'lists of three per 100 words': [(t) => t.per(/\b[\p{L}'-]+, [\p{L}'-]+,? and [\p{L}'-]+\b/gu), 0.15, 'fewer lists of three', 'more lists of three'],
};
const measure = (S) => { const text = S.join(' '), W = S.flatMap(wordsOf), n = W.length || 1, t = { S, L: S.map((s) => wordsOf(s).length), W, per: (re) => (100 * (text.match(re) || []).length) / n }, freq = new Map(); for (const w of W) freq.set(w, (freq.get(w) || 0) + 1); return { feat: Object.fromEntries(Object.entries(FEATS).map(([k, v]) => [k, v[0](t)])), freq, n }; };
const stat = (a) => { const m = mean(a); return [m, Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1))]; };
function chunk(S, size) { const out = []; let cur = [], n = 0; for (const s of S) { cur.push(s); n += wordsOf(s).length; if (n >= size) { out.push(cur); cur = []; n = 0; } } if (n > size * 0.6 || !out.length) out.push(cur); else out.at(-1).push(...cur); return out; }
/** Distance in the spirit of Burrows' Delta: how many of your own spreads away the draft is, over habits and common words. */
const dist = (m, v) => { const f = Object.entries(v.features).map(([k, [a, sd]]) => Math.abs(m.feat[k] - a) / Math.max(sd, FEATS[k][1])), w = v.words.map(([x, a, sd]) => Math.abs((100 * (m.freq.get(x) || 0)) / m.n - a) / Math.max(sd, 0.12 + a * 0.15)), cap = (a) => mean(a.map((x) => Math.min(4, x))); return 0.5 * cap(f) + 0.5 * cap(w); };
/** Build a profile. Its scale comes from how far pieces of your own text sit from a profile made without them. */
export function learn(texts) {
  const S = texts.flatMap(sentences), n = S.reduce((s, x) => s + wordsOf(x).length, 0); if (n < 300) throw new Usage(`Only ${n} words of text. Give it at least 300, and better 1500`);
  const build = (cs) => { const M = cs.map(measure), all = new Map(); for (const m of M) for (const [w, k] of m.freq) all.set(w, (all.get(w) || 0) + k); const top = [...all].sort((a, b) => b[1] - a[1]).filter(([w]) => M.filter((m) => m.freq.has(w)).length >= Math.min(M.length, Math.max(2, M.length / 2))).slice(0, 60).map(([w]) => [w, ...stat(M.map((m) => (100 * (m.freq.get(w) || 0)) / m.n))]); return { features: Object.fromEntries(Object.keys(FEATS).map((k) => [k, stat(M.map((m) => m.feat[k]))])), words: top }; };
  const r3 = (x) => +x.toFixed(3), C = chunk(S, Math.max(90, Math.min(250, n / 6))), v = build(C), self = [], open = new Map(); for (const size of [50, 120, 250]) { const P = chunk(S, size), step = Math.max(1, Math.ceil(P.length / 20)); if (P.length < 4 && self.length) { const [, m, sd] = self.at(-1); self.push([size, r3(m * 0.8), r3(sd * 0.8)]); continue; } const [m, sd] = stat(P.filter((_, i) => i % step === 0).map((c) => { const out = new Set(c); return dist(measure(c), build(chunk(S.filter((x) => !out.has(x)), Math.max(90, Math.min(250, n / 6))))); })); self.push([size, r3(m), r3(Math.max(sd || 0, m * 0.12))]); }
  for (const s of S) { const w = wordsOf(s)[0]; open.set(w, (open.get(w) || 0) + 1); }
  return { version: 1, words: v.words.map(([w, a, b]) => [w, r3(a), r3(b)]), features: Object.fromEntries(Object.entries(v.features).map(([k, a]) => [k, a.map(r3)])), self, total: n, pieces: C.length, openers: [...open].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([w, k]) => [w, r3((100 * k) / S.length)]) };
}
const STOCK = ['delve', 'tapestry', 'leverage', 'seamless', 'seamlessly', 'robust', 'crucial', 'elevate', 'unlock', 'landscape', 'testament', 'foster', 'pivotal', 'moreover', 'furthermore', 'additionally', 'realm', 'embark', 'vibrant', 'intricate', 'comprehensive', 'streamline', 'empower', 'underscore', 'underscores', 'navigate', 'game-changer', 'cutting-edge', 'holistic', 'synergy', 'nestled', 'boasts', 'harness', 'transformative', "it's worth noting", 'in conclusion', 'not only', 'at the end of the day', "in today's"];
export function check(text, v) {
  const S = sentences(text), m = measure(S); if (m.n < 40) throw new Usage(`The draft has ${m.n} words. It needs at least 40 to measure`); const d = dist(m, v), noise = 1 + 0.9 * Math.sqrt(Math.max(0, 150 / m.n - 0.6)), at = Math.min(250, Math.max(50, m.n)), k = at < 120 ? 0 : 1, u = Math.log(at / v.self[k][0]) / Math.log(v.self[k + 1][0] / v.self[k][0]), mix = (i) => v.self[k][i] * (1 - u) + v.self[k + 1][i] * u, z = (d - mix(1)) / mix(2), score = Math.round(100 / (1 + Math.exp((z - 1.2) * 1.3)));
  const off = Object.entries(v.features).map(([k, [a, sd]]) => ({ what: k, you: a, draft: m.feat[k], z: (m.feat[k] - a) / Math.max(sd, FEATS[k][1]) / noise })).filter((x) => Math.abs(x.z) > 1.6).sort((a, b) => Math.abs(b.z) - Math.abs(a.z)).map((x) => ({ ...x, fix: FEATS[x.what][x.z > 0 ? 2 : 3] })), low = ` ${wordsOf(text).join(' ')} `, own = new Set(v.words.map((w) => w[0]));
  return { score, distance: +d.toFixed(3), words: m.n, off, stock: STOCK.filter((w) => !own.has(w) && low.includes(` ${w.replace('-', ' ')} `)), missing: v.words.filter(([w, a]) => a > 0.7 && !m.freq.has(w) && m.n > 150).slice(0, 5).map((w) => w[0]), long: S.map((s) => ({ s, n: wordsOf(s).length })).filter((x) => x.n > v.features[LEN][0] + 2.6 * Math.max(4, v.features[SPREAD][0])).slice(0, 3) };
}
export function guide(v) {
  const g = (k) => v.features[k][0], L = [`Write in this person's voice. Measured from ${v.total} of their words:`, `- Sentences average ${Math.round(g(LEN))} words, ${g(SPREAD) / g(LEN) > 0.55 ? 'and vary a lot in length' : 'and stay close to that length'}. ${Math.round(g(SHORT))}% are 6 words or fewer.`], say = (k, none, some, lo, hi) => { const x = g(k); L.push(`- ${x < lo ? none : x > hi ? `${some} (about ${x.toFixed(1)} per 100 words)` : `${some}, sparingly (${x.toFixed(1)} per 100 words)`}.`); };
  say('dashes per 100 words', 'No dashes', 'Uses dashes', 0.08, 0.6); say('exclamation marks per 100 words', 'No exclamation marks', 'Uses exclamation marks', 0.08, 0.8); say('commas per 100 words', 'Almost no commas', 'Uses commas', 1.5, 6); if (g('contractions per 100 words') > 0.8) L.push('- Uses contractions.'); else if (v.words.some((w) => w[0] === 'the')) L.push('- Writes words out in full, few contractions.'); if (g('questions, % of sentences') > 8) L.push('- Asks questions often.'); L.push(`- Often starts sentences with: ${v.openers.slice(0, 5).map((o) => o[0]).join(', ')}.`, '- No stock phrases. Keep their facts, and invent none.'); return L.join('\n');
}
await runCli(import.meta.url, HELP, { voice: 'str', out: 'str' }, (o) => {
  const [cmd, ...files] = o._; if (cmd === 'learn') { if (!files.length) throw new Usage('Give it some of your own texts'); const v = learn(listFiles(files, ['.txt', '.md', '.markdown']).map((f) => readText(f))), out = o.out || 'voice.json'; fs.writeFileSync(out, JSON.stringify(v) + '\n'); return { text: `Learned from ${v.total} words in ${plural(v.pieces, 'piece')}. Wrote ${out}.${v.total < 1500 ? ' More text would make it steadier.' : ''}`, json: v }; }
  if (!['guide', 'check'].includes(cmd)) throw new Usage('Use learn, guide or check'); const v = JSON.parse(readText(o.voice || 'voice.json')); if (cmd === 'guide') return { text: guide(v), json: { guide: guide(v) } }; const r = check(readText(files[0]), v), n = (x) => (Math.abs(x) >= 10 ? Math.round(x) : x.toFixed(1)), T = [`${r.score} of 100. ${r.score >= 60 ? 'It could be yours.' : r.score >= 35 ? 'Close, with a few things off.' : 'It does not sound like you.'}`];
  if (r.off.length) T.push('', ...r.off.slice(0, 6).map((x) => `  ${x.what}: you ${n(x.you)}, draft ${n(x.draft)}. Try ${x.fix}.`)); if (r.stock.length) T.push('', `  Stock words that are not among yours: ${r.stock.slice(0, 10).join(', ')}`); if (r.missing.length) T.push(`  Words you use all the time that are missing: ${r.missing.join(', ')}`); if (r.long.length) T.push(...r.long.map((x) => `  Too long for you (${x.n} words): ${x.s.slice(0, 80)}...`)); return { text: T.join('\n'), json: r, code: r.score >= 35 ? 0 : 1 };
});
