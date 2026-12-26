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
json-mender: get valid JSON out of a model's reply without paying for another try.

  some-model "..." | json-mender                      print the repaired JSON
  json-mender reply.txt --schema order.schema.json    also check it, and fix types where that is safe
  json-mender reply.txt --schema s.json --retry       when it still does not fit, print a short message to send back

  --partial     accept a reply that was cut off, keeping what is complete
  --compact     print on one line
  --json        report what was fixed, with the value

Exit code 0: valid. 1: could not be made valid, or does not fit the schema.
`;
/** A forgiving JSON reader. It records every repair it makes. */
export function mend(src) {
  let s = src.replace(/^\uFEFF/, ''); const fixes = [], fix = (m) => { if (!fixes.includes(m)) fixes.push(m); }; try { return { value: JSON.parse(s), fixes, cut: false }; } catch { /* needs work */ }
  const fences = [...s.matchAll(/```(?:json5?|javascript|js)?[ \t]*\n([\s\S]*?)(?:```|$)/gi)].map((m) => m[1]).filter((b) => /[[{]/.test(b)); if (fences.length) { s = fences.sort((a, b) => b.length - a.length)[0]; fix('took it out of a code block'); try { return { value: JSON.parse(s), fixes, cut: false }; } catch { /* keep going */ } }
  const starts = []; for (let i = 0, d = 0, q = null; i < s.length; i++) { const c = s[i]; if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; } if (d && c === '"') { q = c; continue; } if (c === '{' || c === '[') { if (!d) starts.push(i); d++; } else if ((c === '}' || c === ']') && d) d--; } if (!starts.length) { const t = s.trim(); if (/^(-?\d|true$|false$|null$|")/.test(t)) try { return { value: JSON.parse(t), fixes, cut: false }; } catch { /* no */ } return { error: 'There is no JSON in the text', fixes }; }
  const tries = starts.slice(0, 12).map((at) => { const f = [], add = (m) => { if (!f.includes(m)) f.push(m); }, p = new Reader(s, at, add); try { const value = p.value(); return { value, end: p.i, at, f, cut: p.cut, junk: p.junk }; } catch (e) { return { bad: e.message, at }; } }).filter((t) => !t.bad); if (!tries.length) return { error: 'The text has brackets but nothing that reads as JSON', fixes }; const best = tries.sort((a, b) => (a.junk - b.junk) || (b.end - b.at) - (a.end - a.at))[0]; if (s.slice(0, best.at).trim() || s.slice(best.end).trim()) fix('dropped the text around it'); return { value: best.value, fixes: [...fixes, ...best.f], cut: best.cut };
}
class Reader {
  constructor(s, i, fix) { this.s = s; this.i = i; this.fix = fix; this.cut = false; this.junk = 0; }
  ws() { for (;;) { while (/\s/.test(this.s[this.i] || '')) this.i++; if (this.s.startsWith('//', this.i) || (this.s[this.i] === '#' && /\s/.test(this.s[this.i + 1] || ''))) { this.fix('removed comments'); while (this.i < this.s.length && this.s[this.i] !== '\n') this.i++; } else if (this.s.startsWith('/*', this.i)) { this.fix('removed comments'); const e = this.s.indexOf('*/', this.i); this.i = e < 0 ? this.s.length : e + 2; } else return; } }
  end() { if (this.i >= this.s.length) { if (!this.cut) this.fix('closed a reply that was cut off'); this.cut = true; return true; } return false; }
  value() { this.ws(); const c = this.s[this.i]; if (this.end()) return undefined; if (c === '{') return this.object(); if (c === '[') return this.array(); if ('"\'`\u201c\u2018'.includes(c)) return this.string(); return this.bare(); }
  object() { this.i++; const o = {}; for (;;) { this.ws(); if (this.end()) return o; let c = this.s[this.i]; if (c === '}') { this.i++; return o; } if (c === ',') { this.i++; this.fix('removed extra commas'); continue; } if (c === ']') { this.fix('fixed a bracket that did not match'); this.i++; return o; } let k; if ('"\'`\u201c\u2018'.includes(c)) k = this.string(true); else { const m = /^[\p{L}_$][\p{L}\d_$.-]*|^\d+/u.exec(this.s.slice(this.i, this.i + 200)); if (!m) { this.i++; this.junk++; continue; } k = m[0]; this.i += k.length; this.fix('quoted the keys'); } this.ws(); if (this.end()) return o; if (this.s[this.i] === ':' || this.s[this.i] === '=') { if (this.s[this.i] === '=') { this.fix('changed = to :'); if (this.s[this.i + 1] === '>') this.i++; } this.i++; } else { this.fix('added a missing colon'); this.junk++; } const wasCut = this.cut, v = this.value(); if (v !== undefined) Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true }); if (this.cut && !wasCut) return o; this.sep('}'); if (this.cut) return o; } }
  array() { this.i++; const a = []; for (;;) { this.ws(); if (this.end()) return a; const c = this.s[this.i]; if (c === ']') { this.i++; return a; } if (c === ',') { this.i++; this.fix('removed extra commas'); continue; } if (c === '}') { this.fix('fixed a bracket that did not match'); return a; } if (/^\.{3}|^\u2026/.test(this.s.slice(this.i, this.i + 3))) { this.i += this.s[this.i] === '.' ? 3 : 1; this.fix('removed "..."'); continue; } const at = this.i, v = this.value(); if (v !== undefined) a.push(v); if (this.cut) return a; if (this.i === at) { this.i++; this.junk++; } this.sep(']'); } }
  sep(close) { this.ws(); const c = this.s[this.i]; if (c === ',') { this.i++; this.ws(); if (this.s[this.i] === close) this.fix('removed extra commas'); } else if (c !== close && c !== undefined && c !== '}' && c !== ']') this.fix('added missing commas'); }
  string(key) {
    const open = this.s[this.i], close = { '\u201c': '\u201d', '\u2018': '\u2019' }[open] || open; if (open !== '"') this.fix('changed the quotes to double quotes'); this.i++; let out = ''; for (;;) { if (this.i >= this.s.length) { this.end(); return key ? undefined : out; } const c = this.s[this.i]; if (c === '\\') { const n = this.s[this.i + 1]; if (n === undefined) { this.i++; continue; } const map = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', '"': '"', '\\': '\\', '/': '/', "'": "'", '`': '`' }; if (n === 'u') { const h = this.s.slice(this.i + 2, this.i + 6); if (/^[\da-f]{4}$/i.test(h)) { out += String.fromCharCode(parseInt(h, 16)); this.i += 6; continue; } } if (n in map) { out += map[n]; if (n === "'" || n === '`') this.fix('fixed bad escapes'); } else { out += n === '\n' ? '' : `\\${n}`; this.fix('fixed bad escapes'); } this.i += 2; continue; }
      if (c === close || (open === '\u201c' && c === '"')) { const rest = /^\s*(.?)/s.exec(this.s.slice(this.i + 1, this.i + 200))[1], after = this.s.slice(this.i + 1); const ends = rest === '' || (key ? /[:=]/.test(rest) : /[}\]]/.test(rest) ? true : rest === ',' ? /^\s*,\s*(["'`\u201c{[\]}\d-]|\/\/|true|false|null|None|True|False|[\p{L}_$][\w$]*\s*:|$)/u.test(after) : /^\s*\n\s*["'}\]]/.test(after) || /^\s*(\/\/|\/\*)/.test(after) || /^\s*"[^"\n]*"\s*:/.test(after)); if (ends) { this.i++; const m = /^\s*\+\s*(["'])/.exec(this.s.slice(this.i)); if (m) { this.i += m[0].length - 1; this.fix('joined split strings'); return out + this.string(); } return out; } out += c; this.i++; this.fix('escaped quotes inside a string'); continue; }
      if (c === '\n' || c === '\r' || c === '\t') this.fix('escaped line breaks inside a string'); out += c; this.i++; }
  }
  bare() { const m = /^[^\s,\]}:][^,\]}\n]*/.exec(this.s.slice(this.i, this.i + 4000)); if (!m) { this.i++; this.junk++; return undefined; } const lit = /^(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null|True|False|None)(?=\s+["'])/.exec(m[0]); let t = (lit ? lit[0] : m[0]).replace(/\s*(\/\/|\/\*).*$/, '').trimEnd(); this.i += t.length; const last = this.i >= this.s.length; if (/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/.test(t)) { if (last) this.end(); return Number(t); } const K = { true: true, false: false, null: null, None: null, True: true, False: false, undefined: null, NaN: null, Infinity: null, nil: null, TRUE: true, FALSE: false, NULL: null }; if (t in K) { if (!['true', 'false', 'null'].includes(t)) this.fix(`changed ${t} to ${K[t]}`); return K[t]; } if (last && ['true', 'false', 'null'].some((w) => w.startsWith(t))) { this.end(); return undefined; } if (/^-?\d{1,3}(_\d{3})+$/.test(t) || /^[+]?\d+(\.\d+)?$/.test(t) || /^-?\.\d+$/.test(t)) { this.fix('cleaned up numbers'); return Number(t.replace(/_|\+/g, '')); } if (last) { this.end(); } this.fix('quoted bare words'); return t; }
}
const kind = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);
/** Check a value against a common part of JSON Schema, turning "3" into 3 and the like where nothing is lost. */
export function fitTo(v, s, root = s, at = '$', E = [], F = []) {
  if (s === true || !s) return { value: v, errors: E, fixes: F }; if (s.$ref) { const t = s.$ref.replace(/^#\/?/, '').split('/').filter(Boolean).reduce((o, k) => o?.[k.replace(/~1/g, '/').replace(/~0/g, '~')], root); if (!t) { E.push(`${at}: the schema points to ${s.$ref}, which is not there`); return { value: v, errors: E, fixes: F }; } return fitTo(v, t, root, at, E, F); } const alt = s.anyOf || s.oneOf; if (alt) { const rs = alt.map((x) => fitTo(structuredClone(v), x, root, at, [], [])), good = rs.find((r) => !r.errors.length); if (good) { F.push(...good.fixes); return { value: good.value, errors: E, fixes: F }; } E.push(rs.sort((a, b) => a.errors.length - b.errors.length)[0].errors[0]); return { value: v, errors: E, fixes: F }; }
  const want = s.type ? [].concat(s.type) : null, is = (x) => want.some((t) => t === kind(x) || (t === 'number' && kind(x) === 'integer')); if (want && !is(v)) { let n; if (typeof v === 'string') { const t = v.trim(); if ((want.includes('number') || want.includes('integer')) && /^-?\d+(\.\d+)?$/.test(t.replace(/(?<=\d),(?=\d{3}\b)/g, ''))) n = Number(t.replace(/,/g, '')); else if (want.includes('boolean') && /^(true|false|yes|no)$/i.test(t)) n = /^(true|yes)$/i.test(t); else if (want.includes('null') && /^(null|none|)$/i.test(t)) n = null; else if (want.includes('array') || want.includes('object')) { const m = /^[[{]/.test(t) ? mend(t) : {}; if (m.value !== undefined) n = m.value; } } else if (want.includes('string') && ['number', 'boolean'].includes(typeof v)) n = String(v); if (n === undefined && want.includes('array') && v !== null && !Array.isArray(v) && fitTo(structuredClone(v), s.items || true, root, at, [], []).errors.length === 0) n = [v]; if (n !== undefined && is(n)) { F.push(`${at}: turned ${kind(v)} into ${kind(n)}`); v = n; } else { E.push(`${at} is ${kind(v)}, but must be ${want.join(' or ')}`); return { value: v, errors: E, fixes: F }; } }
  if (s.enum && !s.enum.some((x) => JSON.stringify(x) === JSON.stringify(v))) { const near = typeof v === 'string' && s.enum.find((x) => typeof x === 'string' && x.toLowerCase().replace(/[\s_-]/g, '') === v.trim().toLowerCase().replace(/[\s_-]/g, '')); if (near) { F.push(`${at}: "${v}" became "${near}"`); v = near; } else E.push(`${at} is ${JSON.stringify(v)}, but must be one of ${s.enum.map((x) => JSON.stringify(x)).join(', ')}`); } if ('const' in s && JSON.stringify(s.const) !== JSON.stringify(v)) E.push(`${at} must be ${JSON.stringify(s.const)}`);
  if (typeof v === 'number') { if (v < s.minimum) E.push(`${at} is ${v}, below ${s.minimum}`); if (v > s.maximum) E.push(`${at} is ${v}, above ${s.maximum}`); } if (typeof v === 'string') { if (v.length < s.minLength) E.push(`${at} is shorter than ${s.minLength}`); if (v.length > s.maxLength) E.push(`${at} is longer than ${s.maxLength}`); if (s.pattern && !new RegExp(s.pattern, 'u').test(v)) E.push(`${at} does not match ${s.pattern}`); } if (Array.isArray(v)) { if (v.length < s.minItems) E.push(`${at} has ${v.length} items, fewer than ${s.minItems}`); if (v.length > s.maxItems) E.push(`${at} has ${v.length} items, more than ${s.maxItems}`); if (s.items) v = v.map((x, i) => fitTo(x, s.items, root, `${at}[${i}]`, E, F).value); }
  if (kind(v) === 'object') { const P = s.properties || {}; for (const k of s.required || []) if (!(k in v)) { const n = (x) => x.toLowerCase().replace(/[\s_-]/g, ''), a = Object.keys(v).find((x) => !(x in P) && n(x) === n(k)); if (a) { v[k] = v[a]; delete v[a]; F.push(`${at}: renamed "${a}" to "${k}"`); } else if (P[k] && 'default' in P[k]) { v[k] = P[k].default; F.push(`${at}.${k}: filled in the default`); } else E.push(`${at}.${k} is missing`); } for (const k of Object.keys(v)) { if (P[k]) v[k] = fitTo(v[k], P[k], root, `${at}.${k}`, E, F).value; else if (s.additionalProperties === false) { delete v[k]; F.push(`${at}: dropped "${k}", which is not in the schema`); } else if (s.additionalProperties && s.additionalProperties !== true) v[k] = fitTo(v[k], s.additionalProperties, root, `${at}.${k}`, E, F).value; } } return { value: v, errors: E, fixes: F };
}
await runCli(import.meta.url, HELP, { schema: 'str', retry: 'bool', partial: 'bool', compact: 'bool' }, (o) => {
  const r = mend(readText(o._[0])); if (r.error) return { text: o.retry ? 'Your last reply had no JSON in it. Reply with the JSON value only: no text before or after it.' : r.error, json: { ok: false, errors: [r.error], fixes: r.fixes }, code: 1 }; let v = r.value, E = [], F = [...r.fixes]; if (r.cut && !o.partial) E.push('The reply was cut off before the end'); if (o.schema) { let s; try { s = JSON.parse(readText(o.schema)); } catch (e) { if (e instanceof Usage) throw e; throw new Usage(`The schema is not valid JSON: ${e.message}`); } const q = fitTo(v, s); v = q.value; E.push(...q.errors); F.push(...q.fixes); } const json = { ok: !E.length, fixes: F, errors: E, value: v }; if (E.length) return { text: o.retry ? `Your last reply was close. Change only this and send the whole JSON again, with nothing around it:\n${E.slice(0, 12).map((e) => `- ${e}`).join('\n')}` : ['Not usable yet:', ...E.map((e) => `  ${e}`)].join('\n'), json, code: 1 }; if (F.length && !o.json) process.stderr.write(`json-mender: ${F.join('; ')}\n`); return { text: JSON.stringify(v, null, o.compact ? 0 : 2), json };
});
