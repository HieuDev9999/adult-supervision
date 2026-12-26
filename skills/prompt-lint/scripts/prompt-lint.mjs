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
prompt-lint: find the lines in a prompt, rules file or skill that waste tokens or pull against each other.

  prompt-lint CLAUDE.md
  prompt-lint prompts/*.md --max 1500

  --max N       warn when a file is over this many tokens (default 2000)
  --strict      exit with code 1 on warnings too
  --json        machine output
`;
const OPP = [[/\b(concise|brief|short|terse)\b/i, /\b(detailed|thorough|comprehensive|exhaustive|in depth|long)\b/i, 'length'], [/\b(always|must) ask\b|\bask (first|before|the user)\b/i, /\b(never|don'?t|do not) ask\b|\bwithout asking\b/i, 'asking'], [/\b(only|just) (json|code)\b|\bno (prose|explanations?|commentary)\b/i, /\b(explain|describe|walk (me|the user) through)\b/i, 'output'], [/\bnever (use|add|write) (emoji|emojis)\b|\bno emojis?\b/i, /\buse emojis?\b/i, 'emoji'], [/\b(don'?t|do not|never|no) (add |write |leave )?comments?\b/i, /\b(add|write|include) (clear |helpful |detailed )?comments\b/i, 'comments'], [/\b(use|prefer) tabs\b/i, /\b(use|prefer) (2|4|two|four)?[ -]?spaces\b/i, 'indent'], [/\b(use|prefer) single quotes\b/i, /\b(use|prefer) double quotes\b/i, 'quotes'], [/\b(don'?t|do not|never) (change|modify|edit|touch)\b/i, /\b(feel free to|you may|can) (refactor|change|rewrite)\b/i, 'scope']];
const VAGUE = /\b(high[- ]quality|best practices?|clean code|modern (design|look)|professional(-looking)?|user[- ]friendly|robust|world[- ]class|beautiful|as (needed|appropriate)|properly|appropriately|good (code|design|performance)|state[- ]of[- ]the[- ]art|make sure it works)\b/i, FILLER = /\b(you are an? (expert|world[- ]class|senior|highly)[^.\n]*|take a deep breath|think step by step|i will tip|very important to my career|please note that|it is important to (note|remember)( that)?|in order to|your goal is to)\b/i, STOP = new Set('the a an to of in and or for with on is are be it this that you your not do use when if as at by from all any always never don\'t avoid must should no'.split(' '));
export const tokens = (s) => Math.ceil(s.length / 4 + (s.match(/[^\x00-\x7f]/g)?.length || 0) / 3);
export function lint(text, { max = 2000 } = {}) {
  const L = text.split('\n'), out = [], add = (line, level, code, msg) => out.push({ line, level, code, msg }), rules = []; let fence = false; L.forEach((l, i) => { if (/^\s*(```|~~~)/.test(l)) { fence = !fence; return; } if (fence || /^#{1,6}\s/.test(l) || !l.trim() || /^\s*\|/.test(l)) return; for (const s of l.replace(/`[^`]*`/g, 'code').split(/(?<=[.!?])\s+(?=[A-Z])/)) { const t = s.replace(/^\s*(?:[-*+]|\d+\.)\s*/, '').trim(); if (t.length > 8) rules.push({ line: i + 1, t, set: new Set(t.toLowerCase().match(/[\p{L}\d'-]+/gu)?.filter((w) => !STOP.has(w)) || []) }); } }); if (fence) add(L.length, 'error', 'fence', 'A code block is opened and never closed, so everything after it reads as code');
  const n = tokens(text); if (n > max) add(1, 'warn', 'long', `About ${n} tokens, sent on every turn if this is a rules file. Move rarely used parts to a file that is read only when needed`);
  for (const [a, b, what] of OPP) { const x = rules.find((r) => a.test(r.t)), y = rules.find((r) => b.test(r.t) && r !== x && !a.test(r.t)); if (x && y) add(Math.max(x.line, y.line), 'warn', 'conflict', `Pulls against line ${Math.min(x.line, y.line)} about ${what}. Say which one wins, or when each applies`); }
  const same = (a, b) => { if (a.set.size < 3 || b.set.size < 3) return 0; let k = 0; for (const w of a.set) if (b.set.has(w)) k++; return k / (a.set.size + b.set.size - k); }; const flip = (s) => /\b(never|don'?t|do not|avoid|no)\b/i.test(s); for (let i = 0; i < rules.length; i++) for (let j = 0; j < i; j++) { const k = same(rules[i], rules[j]); if (k >= 0.7) { if (flip(rules[i].t) !== flip(rules[j].t)) add(rules[i].line, 'error', 'contradiction', `Says the opposite of line ${rules[j].line}`); else add(rules[i].line, 'warn', 'repeat', `Says the same as line ${rules[j].line}`); break; } }
  for (const r of rules) { const v = VAGUE.exec(r.t), f = FILLER.exec(r.t); if (v && !/\d|`|e\.g\.|for example|such as|:/.test(r.t)) add(r.line, 'warn', 'vague', `"${v[0]}" cannot be checked. Name what you would look for`); if (f) add(r.line, 'info', 'filler', `"${f[0].slice(0, 48)}" can go without changing what is asked`); if (/\b(it|this|that|they)\b/i.test(r.t.split(/\s+/)[0]) && /^(it|that|they) (should|must|needs?)/i.test(r.t) ) add(r.line, 'info', 'pointer', 'Starts with a word that points elsewhere. Name the thing'); } const caps = L.map((l, i) => [i + 1, (l.match(/\b(IMPORTANT|MUST|NEVER|ALWAYS|CRITICAL|WARNING)\b/g) || []).length]).filter((x) => x[1]), total = caps.reduce((s, x) => s + x[1], 0); if (total > 6 && total > rules.length * 0.2) add(caps[0][0], 'warn', 'shouting', `${total} words in capitals across ${rules.length} rules. When everything is critical, nothing stands out`); L.forEach((l, i) => { const m = /\b(TODO|TBD|FIXME|XXX|lorem ipsum|\[insert[^\]]*\]|<your[^>]*>)/i.exec(l); if (m) add(i + 1, 'error', 'placeholder', `"${m[0]}" was left in`); const p = /(?:sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|AKIA[0-9A-Z]{16}|AIza[\w-]{35})/.exec(l); if (p) add(i + 1, 'error', 'secret', 'This looks like a live key. Remove it and replace the key'); }); const neg = rules.filter((r) => /^(never|don'?t|do not|avoid|no)\b/i.test(r.t)); if (neg.length >= 6 && neg.length > rules.length * 0.45) add(neg[0].line, 'info', 'negative', `${neg.length} of ${rules.length} rules say only what not to do. Say what to do instead where you can`); const vars = new Set([...text.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)].map((m) => m[1])); return { tokens: n, rules: rules.length, variables: [...vars], issues: out.sort((a, b) => a.line - b.line) };
}
await runCli(import.meta.url, HELP, { max: 'num', strict: 'bool' }, (o) => {
  const files = o._.length ? o._ : ['-'], T = [], J = []; let bad = 0; for (const f of files) { const r = lint(readText(f), { max: o.max ?? 2000 }); J.push({ file: f, ...r }); T.push(`${f}  about ${r.tokens} tokens, ${plural(r.rules, 'instruction')}`, ...r.issues.map((i) => `  ${String(i.line).padStart(4)}  ${i.level.padEnd(5)} ${i.msg}`)); if (!r.issues.length) T.push('  nothing to fix'); bad += r.issues.filter((i) => i.level === 'error' || (o.strict && i.level === 'warn')).length; } return { text: T.join('\n'), json: files.length > 1 ? J : J[0], code: bad ? 1 : 0 };
});
