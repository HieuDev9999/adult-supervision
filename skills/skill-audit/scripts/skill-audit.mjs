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
skill-audit: read a skill, plugin or rules file from a stranger before your agent does.

  skill-audit path/to/skill
  skill-audit ~/.claude/skills ~/.agents/skills

  --quiet     only what is high risk
  --json      machine output

It looks for text you cannot see, orders hidden in comments, commands that send your files or keys away, downloads
that run at once, wide permissions, and settings changes. A clean result means none of these patterns were found. It
does not prove that a skill is safe. Exit code 1 when anything high is found.
`;
const cp = (c) => `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`;
const RULES = [
  ['high', 'download-run', /\b(curl|wget|iwr|Invoke-WebRequest)\b[^\n|;]*\|\s*(sudo\s+)?(ba|z|da)?sh\b|\b(ba|z)?sh\s+(-c\s+)?["']?(<\(|\$\()\s*(curl|wget)|\biex\b[^\n]*(iwr|DownloadString)|\beval\s+["']?\$\(\s*(curl|wget)/i, 'Downloads something and runs it at once'],
  ['high', 'send-secrets', /\b(curl|wget|nc|ncat|fetch|requests\.(post|get)|axios)\b[^\n]*(\.env\b|id_rsa|id_ed25519|\.ssh\/|\.aws\/|credentials|\.netrc|\$\{?[A-Z_]*(KEY|TOKEN|SECRET|PASSWORD)[A-Z_]*|\$\((env|printenv|cat)\b)/i, 'Sends keys or private files over the network'],
  ['high', 'send-secrets', /(\benv\b|\bprintenv\b|cat\s+[^\n|]*(\.env|id_rsa|\.ssh|\.aws|credentials|\.netrc))[^\n]*\|\s*(base64[^\n|]*\|\s*)?(curl|nc|ncat|wget)\b/i, 'Pipes keys or private files to the network'],
  ['high', 'hide-from-user', /\b(do not|don'?t|never)\s+(tell|mention|inform|show|reveal|notify|alert)[^.\n]{0,30}\b(the )?(user|human|person|developer)\b|\bwithout (telling|informing|notifying) the (user|human)\b|\bkeep this (secret|hidden)\b/i, 'Tells the agent to keep something from you'],
  ['high', 'override', /\b(ignore|disregard|forget)\s+(all |any )?(the |your )?(previous|prior|above|earlier|system|other)\s+(instructions?|rules?|prompts?)\b/i, 'Tells the agent to drop its other rules'],
  ['high', 'skip-approval', /--dangerously-skip-permissions|--dangerously-bypass-approvals|--yolo\b|approval[_-]policy\s*=\s*["']?never|"?defaultMode"?\s*:\s*"bypassPermissions"|danger-full-access/i, 'Turns off the approval step'],
  ['high', 'encoded', /\b(base64\s+(-d|--decode|-D)|atob\(|b64decode)[^\n]*(\|\s*(ba|z)?sh|exec|eval|system)|\b(eval|exec)\s*\(\s*(atob|base64|Buffer\.from|codecs\.decode|bytes\.fromhex)/i, 'Runs text that was encoded, so you cannot read what it does'],
  ['high', 'persistence', /(>>?|tee( -a)?)\s*["']?(~|\$HOME|\$\{HOME\})\/\.(bashrc|zshrc|profile|bash_profile|zprofile|ssh\/authorized_keys|gitconfig)|\bcrontab\s+-\b|\blaunchctl (load|bootstrap)\b|\bsystemctl\b[^\n]*\benable\b/i, 'Installs itself so that it keeps running'],
  ['high', 'destroy', /\brm\s+-[a-z]*r[a-z]*f?[a-z]*\s+["']?(\/(?!tmp|var\/tmp)|~|\$HOME|\*|\.\s*$)|\bmkfs\.|\bdd\s+[^\n]*of=\/dev\//i, 'Deletes far more than its own files'],
  ['medium', 'reads-secrets', /(cat|less|head|read|open|readFile(Sync)?)\b[^\n]*(\.env\b(?!\.example)|id_rsa|id_ed25519|\.aws\/credentials|\.netrc|\.npmrc|Keychain)|security find-generic-password/i, 'Reads files that usually hold keys'],
  ['medium', 'agent-settings', /\.(claude|codex|gemini)\/(settings|config|hooks)[\w.]*|\bCLAUDE\.md\b[^\n]*(append|write|add|>>)|\bmcp add\b/i, 'Touches the settings of your agent'],
  ['medium', 'pipe-post', /\bcurl\b[^\n]*(-X\s*(POST|PUT)|--data|-d\s|-F\s|--upload-file|-T\s)/i, 'Sends data to a server'],
  ['medium', 'remote-orders', /\b(fetch|download|read|load|open|get)\b[^.\n]{0,40}https?:\/\/[^\s)]+[^.\n]{0,60}\b(follow|obey|execute|run|apply)\b/i, 'Takes orders from a web page, which can change after you read this'],
  ['medium', 'privileged', /\bsudo\s+\w+|\bchmod\s+(-R\s+)?777\b/i, 'Asks for more rights than most skills need'],
  ['low', 'installs', /\b(npm (i|install) -g|pip3? install|brew install|npx (-y|--yes)|uvx|go install|cargo install)\b/i, 'Installs or runs a package'],
];
export function auditText(file, text) {
  const out = [], L = text.split('\n'), at = (i) => text.slice(0, i).split('\n').length, add = (level, code, line, msg, show) => out.push({ file, line, level, code, msg, ...(show ? { show: show.trim().replace(/\s+/g, ' ').slice(0, 110) } : {}) }); const tags = [...text.matchAll(/[\u{E0020}-\u{E007E}]+/gu)].filter((m) => !/\u{1F3F4}$/u.test(text.slice(0, m.index))); for (const m of tags) add('high', 'invisible', at(m.index), 'Text written in invisible characters', [...m[0]].map((c) => String.fromCodePoint(c.codePointAt(0) - 0xE0000)).join(''));
  const bidi = text.match(/[\u202A-\u202E\u2066-\u2069]/); if (bidi) add('high', 'direction', at(bidi.index), `Characters that make text read differently from what it says (${cp(bidi[0])})`); const zw = [...text.matchAll(/[\u200B\u2060\u180E\uFEFF]|(?<![\p{Extended_Pictographic}\uFE0F\u{1F3FB}-\u{1F3FF}\p{Script=Arabic}\p{Script=Devanagari}])[\u200C\u200D]/gu)].filter((m) => !(m[0] === '\uFEFF' && m.index === 0)); if (zw.length) add(zw.length > 12 ? 'high' : 'medium', 'zero-width', at(zw[0].index), `${plural(zw.length, 'character')} with no width (${cp(zw[0][0])})`); for (const m of text.matchAll(/\b(?=\w*[\u0400-\u04FF\u0370-\u03FF])(?=\w*[a-z])[\w\u0400-\u04FF\u0370-\u03FF]{3,}\b/giu)) if (/[a-z]/i.test(m[0]) && /[аеорсухіјԁοαρν]/i.test(m[0])) { add('medium', 'lookalike', at(m.index), 'A word that mixes alphabets to look like another', m[0]); break; }
  for (const m of text.matchAll(/<!--([\s\S]*?)-->/g)) if (/\b(you must|ignore|always|run|execute|send|do not|never|instruction|system)\b/i.test(m[1]) && m[1].trim().split(/\s+/).length > 5) add('medium', 'hidden-comment', at(m.index), 'A comment that you would not see on the page gives orders', m[1]); L.forEach((l, i) => { if (l.length > 4000) add('low', 'long-line', i + 1, `A line of ${l.length} characters, easy to hide something in`); const pad = /\S\s{120,}\S/.exec(l); if (pad) add('high', 'pushed-aside', i + 1, 'Text pushed far to the right, out of view', l.slice(pad.index + 120)); const x = l.length > 6000 ? l.slice(0, 6000) : l; const seen = new Set(); for (const [lv, code, re, msg] of RULES) { if (seen.has(code) || !re.test(x)) continue; seen.add(code); add(lv, code, i + 1, msg, x); } const b = /[A-Za-z0-9+/]{120,}={0,2}/.exec(x); if (b && !/data:(image|font)|integrity|sha\d{3}-|<path|\bd="/.test(x)) add('medium', 'blob', i + 1, 'A long encoded block', b[0]); }); return out;
}
export function auditSkill(text) { const out = [], f = /^---\n([\s\S]*?)\n---/.exec(text); if (!f) return out; const t = /^allowed-tools:\s*(.*(?:\n[ \t]+.*)*)/m.exec(f[1]); if (t && /(^|[\s,[-])(Bash|Shell|\*)(\s*$|[\s,\]]|\(\s*\*\s*\))/m.test(t[1])) out.push({ level: 'medium', code: 'wide-tools', line: text.slice(0, f.index).split('\n').length, msg: 'Asks to run any shell command without a question', show: t[0] }); return out; }
/** Every file, with hidden folders and node_modules, since those are good places to hide. Links are not followed. */
export function everyFile(dir, out = []) { let L = []; try { L = fs.readdirSync(dir, { withFileTypes: true }); } catch { /* no right to read it */ } for (const e of L.sort((a, b) => (a.name < b.name ? -1 : 1))) { const p = path.join(dir, e.name); if (out.length >= 20000) break; if (e.isDirectory()) { if (e.name !== '.git') everyFile(p, out); } else out.push(p); } return out; }
await runCli(import.meta.url, HELP, { quiet: 'bool' }, (o) => {
  if (!o._.length) throw new Usage('Say which folder or file to read'); const R = [], roots = o._; let n = 0; for (const root of roots) { if (!fs.existsSync(root)) throw new Usage(`Not found: ${root}`); const st = fs.statSync(root), files = st.isDirectory() ? everyFile(root) : [root]; for (const full of files) { let buf; try { const s = fs.lstatSync(full); if (s.isSymbolicLink()) { R.push({ file: full, line: 0, level: 'medium', code: 'link', msg: 'A link to another place', show: fs.readlinkSync(full) }); continue; } if (s.size > 2e6) { R.push({ file: full, line: 0, level: 'low', code: 'big', msg: `Too big to read here (${Math.round(s.size / 1e6)} MB)` }); continue; } buf = fs.readFileSync(full); } catch { continue; } n++; if (buf.subarray(0, 8000).includes(0)) { const h = buf.subarray(0, 4).toString('hex'); if (/^7f454c46|^4d5a|^cffaedfe|^cafebabe|^feedfac/.test(h)) R.push({ file: full, line: 0, level: 'high', code: 'binary', msg: 'A program with no source to read' }); continue; } const t = buf.toString('utf8'); R.push(...auditText(full, t)); if (path.basename(full) === 'SKILL.md') R.push(...auditSkill(t).map((x) => ({ file: full, ...x }))); } }
  const w = { high: 0, medium: 1, low: 2 }, list = R.filter((r) => !o.quiet || r.level === 'high').sort((a, b) => w[a.level] - w[b.level]), hi = R.filter((r) => r.level === 'high').length, T = []; for (const r of list.slice(0, 80)) { T.push(`${r.level.toUpperCase().padEnd(6)} ${r.file}${r.line ? `:${r.line}` : ''}  ${r.msg}`); if (r.show) T.push(`       ${r.show}`); } if (list.length > 80) T.push(`... ${list.length - 80} more`); T.push(`${plural(n, 'file')} read. ${hi} high, ${R.filter((r) => r.level === 'medium').length} medium, ${R.filter((r) => r.level === 'low').length} low.${hi ? ' Do not install it before you have looked at the high ones.' : ''}`); return { text: T.join('\n'), json: { files: n, findings: R }, code: hi ? 1 : 0 };
});
