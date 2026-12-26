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
shot-lint: keep people, places and light the same across a list of AI video or image prompts.

  shot-lint shots.json                    check the list
  shot-lint shots.json --compile          print finished prompts with the locked wording filled in
  shot-lint --example                     print a sample file

  --max-seconds N   longest shot your video model can make (default 8)
  --max-words N     longest finished prompt (default 120)
  --json            machine output

"bible" holds the exact words for each character, place and look. A shot names them as {mai} or {kitchen}, so the
wording never drifts from one clip to the next.
`;
const EXAMPLE = { style: '35mm film, soft window light, muted greens', bible: { mai: 'Mai, a woman of 30 with a short black bob, a cream linen shirt and a thin silver ring', kitchen: 'a narrow kitchen with green tiles and one tall window on the left' }, shots: [{ id: '1', seconds: 4, time: 'morning', camera: 'slow push in', prompt: '{mai} pours tea in {kitchen}. Steam rises past the window.' }, { id: '2', seconds: 3, time: 'morning', camera: 'static close-up', prompt: 'Close on the ring as {mai} sets the cup down in {kitchen}.' }] };
const CAM = { 'push in': /\b(push(es)? in|dolly in|move(s)? closer|zoom(s)? in)\b/i, 'pull back': /\b(pull(s)? (back|out)|dolly out|zoom(s)? out)\b/i, pan: /\bpan(s|ning)?\b/i, tilt: /\btilt(s|ing)?\b/i, orbit: /\b(orbit(s|ing)?|circles? around|360)\b/i, tracking: /\b(track(s|ing)|follow(s|ing)? (him|her|them|the))\b/i, crane: /\b(crane|jib|rises? above|drone|aerial)\b/i, handheld: /\bhand-?held\b/i, static: /\b(static|locked[- ]off|tripod|still camera)\b/i }, TIME = { day: /\b(midday|noon|daylight|afternoon|bright day|sunny)\b/i, morning: /\b(morning|sunrise|dawn)\b/i, evening: /\b(sunset|dusk|golden hour|evening)\b/i, night: /\b(night|midnight|moonlit|moonlight)\b/i };
const LOOK = { hair: /\b(blond(e)?|brunette|red-?haired|black-?haired|(?:blond|brown|black|red|grey|gray|white|curly|long|short|straight) hair|bald|bob|ponytail|braid(s|ed)?)\b/gi, clothes: /\b((?:\w+ )?(?:shirt|dress|jacket|coat|suit|sweater|hoodie|t-?shirt|skirt|jeans|uniform|scarf|hat|blouse|kimono|ao dai))\b/gi };
export function lint(d, { maxSeconds = 8, maxWords = 120 } = {}) {
  const out = [], say = (shot, level, code, msg) => out.push({ shot, level, code, msg }), bible = d.bible || {}, shots = d.shots || [], keys = Object.keys(bible), used = new Set(), ids = new Set(); if (!shots.length) say('-', 'error', 'empty', 'There are no shots');
  const built = shots.map((s, i) => {
    const id = String(s.id ?? i + 1), raw = String(s.prompt || ''), refs = [...raw.matchAll(/\{([\w -]+)\}/g)].map((m) => m[1]); if (ids.has(id)) say(id, 'error', 'dup-id', 'Two shots have this id'); ids.add(id); if (!raw.trim()) say(id, 'error', 'empty', 'The prompt is empty'); for (const r of refs) { used.add(r); if (!(r in bible)) say(id, 'error', 'unknown-ref', `{${r}} is not in the bible${keys.length ? `. It has ${keys.join(', ')}` : ''}`); }
    for (const k of keys) { const name = /^([A-Z][\p{L}]+)/u.exec(bible[k])?.[1]; for (const n of new Set([name, k].filter((x) => x && x.length > 2))) if (!refs.includes(k) && new RegExp(`(?<![\\p{L}{])${n}(?![\\p{L}}])`, 'u').test(raw)) { say(id, 'error', 'drift', `"${n}" is written by hand. Use {${k}} so the look stays the same`); break; } } const own = raw.replace(/\{[^}]*\}/g, ' '); for (const [what, re] of Object.entries(LOOK)) for (const m of own.matchAll(re)) if (refs.some((r) => bible[r] && new RegExp(re.source, 'i').test(bible[r]) && !bible[r].toLowerCase().includes(m[1].toLowerCase()))) say(id, 'error', 'look-clash', `The shot says "${m[1]}", but the bible describes the ${what} differently`);
    const time = s.time && Object.keys(TIME).find((k) => TIME[k].test(s.time) || k === s.time), txt = `${raw} ${s.camera || ''}`; for (const [k, r] of Object.entries(TIME)) if (time && k !== time && r.test(own)) say(id, 'error', 'light-clash', `Time is ${s.time}, but the prompt says ${r.exec(own)[0]}`); const cams = Object.keys(CAM).filter((k) => CAM[k].test(txt)); if (cams.length > 1 && !(cams.length === 2 && cams.includes('handheld'))) say(id, 'warn', 'many-moves', `${cams.length} camera moves in one shot (${cams.join(', ')}). Models usually follow one`);
    const sec = s.seconds; if (sec === undefined) say(id, 'warn', 'no-length', 'No length given'); else if (!(sec > 0)) say(id, 'error', 'bad-length', 'Length must be above 0'); else if (sec > maxSeconds) say(id, 'error', 'too-long', `${sec}s is over the ${maxSeconds}s limit. Split it into ${Math.ceil(sec / maxSeconds)} shots`); const acts = (own.match(/\b(then|after that|next,|and then|before)\b/gi) || []).length; if (acts && sec && sec / (acts + 1) < 2) say(id, 'warn', 'too-much', `${acts + 1} actions in ${sec}s. Give each at least 2 seconds, or its own shot`); const neg = /\b(no|without|don'?t|avoid|never)\s+([\w ]{3,24})/i.exec(own); if (neg) say(id, 'warn', 'negative', `"${neg[0].trim()}" often makes the thing appear. Say what is there instead`); const q = /["\u201c]([^"\u201d]{12,})["\u201d]/.exec(own); if (q && !s.dialogue) say(id, 'warn', 'text', `Written words ("${q[1].slice(0, 24)}...") tend to come out misspelled. Add them in the edit`);
    const full = [raw.replace(/\{([\w -]+)\}/g, (m, k) => bible[k] ?? m).trim().replace(/[.\s]*$/, '.'), s.time ? `Time of day: ${s.time}.` : '', s.camera ? `Camera: ${s.camera}.` : '', d.style ? `Look: ${d.style}.` : ''].filter(Boolean).join(' ').replace(/\.\.+/g, '.'), w = full.split(/\s+/).length; if (w > maxWords) say(id, 'warn', 'long-prompt', `The finished prompt is ${w} words. Past ${maxWords}, details start to be ignored`); return { id, seconds: sec, prompt: full, refs };
  });
  for (let i = 1; i < shots.length; i++) { const a = shots[i - 1], b = shots[i]; if (a.scene !== undefined && a.scene === b.scene && a.time && b.time && a.time !== b.time) say(String(b.id ?? i + 1), 'error', 'time-jump', `Same scene as shot ${a.id ?? i}, but the time changed from ${a.time} to ${b.time}`); const size = (s) => /\b(extreme close-?up|close-?up|medium|wide|full shot|establishing)\b/i.exec(`${s.camera || ''} ${s.prompt || ''}`)?.[1].toLowerCase().replace('-', ''), x = size(a), y = size(b); if (x && x === y && a.scene === b.scene && built[i].refs[0] && built[i].refs[0] === built[i - 1].refs[0]) say(String(b.id ?? i + 1), 'warn', 'jump-cut', `Same subject and same framing (${y}) as the shot before, which cuts badly`); } for (const k of keys) if (!used.has(k)) say('-', 'warn', 'unused', `{${k}} is in the bible but no shot uses it`); if (!d.style) say('-', 'warn', 'no-style', 'No "style" line, so each clip will pick its own look'); return { issues: out, shots: built, seconds: shots.reduce((s, x) => s + (+x.seconds || 0), 0) };
}
await runCli(import.meta.url, HELP, { compile: 'bool', example: 'bool', 'max-seconds': 'num', 'max-words': 'num' }, (o) => {
  if (o.example) return { text: JSON.stringify(EXAMPLE, null, 2) }; let d; try { d = JSON.parse(readText(o._[0])); } catch (e) { if (e instanceof Usage) throw e; throw new Usage(`The shot file is not valid JSON: ${e.message}`); } if (Array.isArray(d)) d = { shots: d }; const r = lint(d, { maxSeconds: o['max-seconds'] ?? 8, maxWords: o['max-words'] ?? 120 }), bad = r.issues.filter((i) => i.level === 'error'); if (o.compile) return bad.length ? { text: ['Fix these first:', ...bad.map((i) => `  shot ${i.shot}  ${i.msg}`)].join('\n'), json: r, code: 1 } : { text: r.shots.map((s) => `[${s.id}]${s.seconds ? ` ${s.seconds}s` : ''}\n${s.prompt}`).join('\n\n'), json: r };
  return { text: [...r.issues.map((i) => `${i.level.toUpperCase().padEnd(5)} shot ${i.shot}  ${i.msg}`), `${plural(r.shots.length, 'shot')}, ${r.seconds}s in total. ${plural(bad.length, 'error')}, ${plural(r.issues.length - bad.length, 'warning')}.`].join('\n'), json: r, code: bad.length ? 1 : 0 };
});
