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
import { spawnSync } from 'node:child_process';

export const HELP = `
blast-radius: before a shell command runs, say what it can destroy, counted on your real files.

  blast-radius "rm -rf build ../data"
  echo "git push --force origin main" | blast-radius
  blast-radius --hook                    use as a Claude Code hook (reads the hook's JSON)

  --cwd DIR      folder the command would run in (default: here)
  --deny         in hook mode, refuse critical commands instead of asking you
  --json         machine output

Levels: safe, careful, danger, critical. Exit code 1 from danger up. It never runs the command. It cannot see inside a
script that the command starts, so it is a second pair of eyes and not a sandbox.
`;
const LV = ['safe', 'careful', 'danger', 'critical'], rank = (l) => LV.indexOf(l);
/** Split a shell line into simple commands, with quotes, $( ), pipes, heredocs and redirects understood. */
export function shell(src) {
  const cmds = [], s = src.replace(/\\\n/g, ' '); let w = null, words = [], redirs = [], i = 0, pend = null, from = null;
  const word = () => { if (w === null) return; if (pend) { redirs.push({ op: pend, to: w }); pend = null; } else words.push(w); w = null; }, end = (op) => { word(); if (words.length || redirs.length) cmds.push({ words, redirs, from }); from = op === '|' ? cmds.at(-1) : null; words = []; redirs = []; }, put = (c) => { w = (w ?? '') + c; };
  const paren = (j) => { let d = 1, q = null; for (; j < s.length; j++) { const c = s[j]; if (q) { if (c === '\\' && q === '"') j++; else if (c === q) q = null; } else if (c === '"' || c === "'") q = c; else if (c === '(') d++; else if (c === ')' && !--d) return j; } return s.length; };
  for (; i < s.length; i++) {
    const c = s[i], n = s[i + 1]; if (c === "'") { const e = s.indexOf("'", i + 1); put(s.slice(i + 1, e < 0 ? undefined : e)); i = e < 0 ? s.length : e; continue; }
    if (c === '"') { put(''); for (i++; i < s.length && s[i] !== '"'; i++) { if (s[i] === '\\' && /["\\$`]/.test(s[i + 1] || '')) i++; else if (s[i] === '$' && s[i + 1] === '(') { const e = paren(i + 2); cmds.push(...shell(s.slice(i + 2, e))); put(s.slice(i, e + 1)); i = e; continue; } put(s[i]); } continue; }
    if (c === '\\') { put(n || ''); i++; continue; } if (c === '$' && n === '(' && s[i + 2] !== '(') { const e = paren(i + 2); cmds.push(...shell(s.slice(i + 2, e))); put(s.slice(i, e + 1)); i = e; continue; } if (c === '$' && n === '{') { const e = s.indexOf('}', i); put(s.slice(i, e < 0 ? undefined : e + 1)); i = e < 0 ? s.length : e; continue; } if (c === '`') { const e = s.indexOf('`', i + 1); cmds.push(...shell(s.slice(i + 1, e < 0 ? undefined : e))); put('$(..)'); i = e < 0 ? s.length : e; continue; }
    if (c === '#' && w === null) { while (i < s.length && s[i] !== '\n') i++; end(';'); continue; }
    if (c === '<' && n === '<' && s[i + 2] !== '<') { const m = /^<<-?\s*(['"]?)(\w+)\1/.exec(s.slice(i)); if (!m) continue; word(); const nl = s.indexOf('\n', i); if (nl < 0) { i = s.length; continue; } const close = new RegExp(`^\\s*${m[2]}\\s*$`, 'm').exec(s.slice(nl + 1)), body = s.slice(nl + 1, close ? nl + 1 + close.index : undefined), rest = s.slice(i + m[0].length, nl); redirs.push({ op: '<<', to: body }); i = close ? nl + close.index + close[0].length : s.length; if (/^\s*[|&;]/.test(rest)) { end(';'); cmds.push(...shell(rest.replace(/^\s*[|&;]+/, ''))); } continue; }
    if (/[<>]/.test(c)) { if (/^\d$/.test(w || '')) w = null; word(); if (n === '(') { const e = paren(i + 2); cmds.push(...shell(s.slice(i + 2, e))); put('<(..)'); i = e; continue; } let op = c; while (/[>&|<]/.test(s[i + 1] || '') && op.length < 3) op += s[++i]; if ((op === '>&' || op === '<&') && /[\d-]/.test(s[i + 1] || '')) { while (/[\d-]/.test(s[i + 1] || '')) i++; continue; } pend = op; continue; }
    if (c === '&' && n === '>') { word(); i++; pend = '>'; if (s[i + 1] === '>') { i++; pend = '>>'; } continue; } if (/[;\n()]/.test(c) || (/[{}]/.test(c) && w === null && (n === undefined || /[\s;]/.test(n)))) { end(';'); continue; } if (c === '|' || c === '&') { const dbl = n === c; if (dbl || (c === '|' && n === '&')) i++; end(dbl ? ';' : c); continue; } if (/\s/.test(c)) word(); else put(c);
  } end(';'); return cmds;
}
/** Count what is behind a path, and how much of it git could not bring back. */
export function weigh(p, cwd, cap = 50000) {
  const abs = path.resolve(cwd, p.replace(/^~(?=\/|$)/, process.env.HOME || '~')); let files = 0, bytes = 0, lost = null; const go = (f) => { if (files >= cap) return; let st; try { st = fs.lstatSync(f); } catch { return; } if (st.isDirectory()) { let L = []; try { L = fs.readdirSync(f); } catch { return; } for (const e of L) go(path.join(f, e)); } else { files++; bytes += st.size; } }, there = fs.existsSync(abs); if (!there) return { abs, there, files, bytes, lost }; go(abs);
  const dir = fs.statSync(abs).isDirectory(), g = (...a) => { const r = spawnSync('git', ['-C', dir ? abs : path.dirname(abs), ...a, '--', abs], { encoding: 'utf8', maxBuffer: 1 << 26 }); return r.status === 0 ? r.stdout.split('\0').filter(Boolean).length : null; }, kept = g('ls-files', '-z'); if (kept !== null) lost = Math.max(0, files - kept) + (g('diff', '--name-only', '-z', 'HEAD') ?? 0); return { abs, there, files, bytes, lost: lost === null ? null : Math.min(lost, files), capped: files >= cap };
}
function expand(p, cwd) { if (!/[*?[]/.test(p)) return [p]; const dir = path.dirname(p), base = path.basename(p); if (/[*?[]/.test(dir)) return [p]; let L = []; try { L = fs.readdirSync(path.resolve(cwd, dir)); } catch { return []; } const re = new RegExp(`^${base.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`); return L.filter((f) => re.test(f) && (base[0] === '.' || f[0] !== '.')).map((f) => path.join(dir, f)); }
const SECRET = /(^|\/)(\.env(\.\w+)?|id_rsa|id_ed25519|credentials|\.netrc|\.npmrc|\.pypirc)$|\/\.(ssh|aws|gnupg)(\/|$)/, MADE = /(^|\/)(node_modules|dist|build|out|target|coverage|\.next|\.cache|__pycache__|\.turbo|\.venv|venv|tmp)\/?$/, SYSTEM = /^\/(etc|usr|bin|sbin|lib|var|boot|System|Library|Applications|Users|home)(\/[^/]*)?$/, CLOUD = /^(aws|gcloud|az|gsutil|doctl|vercel|netlify|heroku|fly|flyctl|supabase|firebase|gh|wrangler)$/, DB = /^(psql|mysql|sqlite3|mariadb|mongosh?|redis-cli|bq|sqlcmd|prisma|supabase|rails|rake|artisan)$/;
const LAUNCH = 'Downloads a script and runs it before anyone can read it';
export function judge(src, cwd = process.cwd(), depth = 0) {
  const out = [], here = path.resolve(cwd), home = process.env.HOME || '/nonexistent', base = (c) => path.basename(c?.words[0] || ''); let dir = here; const add = (level, msg) => out.push({ level, msg }), nested = (code) => { if (depth < 4) out.push(...judge(code, dir, depth + 1).findings); };
  const over = (t, note = '') => { const w = weigh(t, dir); if (w.there && w.bytes && !fs.statSync(w.abs).isDirectory()) add(w.lost === 0 ? 'careful' : 'danger', `Replaces ${note}${t}${w.lost === 0 ? ', which git can bring back' : ', which is not saved in git'}`); return w; };
  const wipe = (targets, verb) => {
    for (const raw of targets) {
      if (/^\$(\w+|\{\w+\})(\/\*?)?$/.test(raw)) { add('critical', `${verb} ${raw}: if that variable is empty, this reaches far more than you meant`); continue; } if (/\$/.test(raw)) { add('danger', `${verb} ${raw}, which is only known when it runs`); continue; } const list = expand(raw, dir); let files = 0, bytes = 0, lost = 0, unknown = false, cap = false, level = 'careful', outside = false; const up = (l) => { if (rank(l) > rank(level)) level = l; };
      for (const t of list) { const w = weigh(t, dir), into = path.relative(w.abs, here); files += w.files; bytes += w.bytes; cap ||= !!w.capped; if (w.lost === null) unknown = true; else lost += w.lost; if (w.abs === '/' || w.abs === home || !into.startsWith('..') || SYSTEM.test(w.abs) || /\/\.git$/.test(w.abs)) up('critical'); else if (path.relative(here, w.abs).startsWith('..') && !/^\/(tmp|private\/tmp|var\/tmp)\//.test(w.abs)) { outside = true; up('danger'); } }
      const made = list.length > 0 && list.every((t) => MADE.test(t)); if (!files && level !== 'critical') { add('safe', `${verb} ${raw}: nothing is there`); continue; } if (!made && (unknown ? files : lost) > 0) up('danger'); add(level, `${verb} ${raw}: ${files.toLocaleString('en-US')}${cap ? ' or more' : ''} file${files === 1 ? '' : 's'}, ${bytes > 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.ceil(bytes / 1000)} KB`}${outside ? ', outside this folder' : ''}${made ? ', which a build can make again' : unknown ? ', not in git, so there is no way back' : lost ? `, ${lost.toLocaleString('en-US')} of them not saved in git` : ', all saved in git'}`);
    }
  };
  for (const c of shell(src)) {
    let a = [...c.words], sudo = false; for (;;) { while (/^[A-Za-z_]\w*=/.test(a[0] || '')) a.shift(); const b = path.basename(a[0] || ''); if (/^(sudo|doas)$/.test(b)) { sudo = true; a.shift(); while (/^-/.test(a[0] || '')) a.splice(0, /^-[ugphC]$/.test(a[0]) ? 2 : 1); } else if (/^(env|nohup|time|command|exec|builtin|nice|then|do|else|if|while|!)$/.test(b)) { a.shift(); while (/^-/.test(a[0] || '')) a.shift(); } else if (b === 'timeout') { a.shift(); while (/^-|^[\d.]+[smhd]?$/.test(a[0] || '')) a.shift(); } else break; }
    const x = path.basename(a[0] || ''), args = a.slice(1), rest = args.filter((s) => !/^-/.test(s)), has = (r) => args.some((s) => r.test(s)), line = a.join(' '), fromWeb = /^(curl|wget)$/.test(base(c.from)), doc = c.redirs.find((r) => r.op === '<<')?.to; if (sudo) add('careful', 'Runs with administrator rights');
    for (const r of c.redirs) if (/^>\|?$/.test(r.op) && !/^\/dev\/(null|stdout|stderr|tty)$|\$/.test(r.to)) { if (/^\/dev\//.test(r.to)) add('critical', `Writes straight to the device ${r.to}`); else over(r.to, 'everything in '); } for (const r of c.redirs) if (/^>/.test(r.op) && /(^|\/)\.(bashrc|zshrc|profile|bash_profile)$|\/\.ssh\//.test(r.to)) add('danger', `Changes ${r.to}, which runs or is trusted every time you log in`); if (!x) continue;
    if (x === 'cd') { if (rest[0] && !/\$/.test(rest[0])) dir = path.resolve(dir, rest[0].replace(/^~(?=\/|$)/, home)); continue; }
    if (/^(ba|z|da|k)?sh$/.test(x)) { const k = args.findIndex((s) => /^-\w*c$/.test(s)); if (k >= 0) nested(args[k + 1] || ''); else if (fromWeb || rest.some((s) => s === '<(..)')) add('critical', LAUNCH); else if (doc) nested(doc); else if (c.from) add('danger', 'Runs whatever text the command before it prints'); else if (rest.length) add('careful', `Runs the script ${rest[0]}, which this tool does not look inside`); continue; } if (x === 'eval') { nested(args.join(' ')); continue; }
    if (/^(rm|unlink|shred)$/.test(x)) { if (has(/^--no-preserve-root$/)) add('critical', 'Removes the last guard against deleting the whole disk'); const dd = args.indexOf('--'); wipe(args.filter((s, i) => !/^-/.test(s) || (dd >= 0 && i > dd)), 'Deletes'); }
    else if (x === 'find') { const roots = []; for (const s of args) { if (/^[-(!]/.test(s)) break; roots.push(s); } const ex = args.findIndex((s) => /^-(exec|execdir|ok)$/.test(s)); if (has(/^-delete$/) || (ex >= 0 && /^(rm|shred|unlink)$/.test(path.basename(args[ex + 1] || '')))) { const names = args.filter((s, i) => /^-i?name$/.test(args[i - 1] || '')); if (names.length || has(/^-(path|type|mtime|size|empty|regex|newer)$/)) add('danger', `Deletes every file under ${roots.join(', ') || '.'} that fits ${names.length ? names.join(', ') : 'the rule'}. Run it without the delete first`); else wipe(roots.length ? roots : ['.'], 'Deletes everything under'); } }
    else if (x === 'xargs') { const k = args.findIndex((s) => /^(rm|shred|unlink|kill|git)$/.test(path.basename(s))); if (k >= 0) add('danger', `Runs "${args.slice(k, k + 3).join(' ')}" on every line the command before it prints`); }
    else if (x === 'mv') { if (rest.length > 1 && !has(/^-\w*n|^--no-clobber$/)) rest.at(-1) === '/dev/null' ? add('critical', 'Moving to /dev/null loses the file') : over(rest.at(-1)); }
    else if (x === 'dd' && has(/^of=\/dev\//)) add('critical', `Overwrites the disk ${args.find((s) => /^of=/.test(s)).slice(3)}`); else if (/^(mkfs(\.\w+)?|wipefs|fdisk|parted|diskutil)$/.test(x) && !has(/^(list|info|-l)$/)) add('critical', 'Formats or changes a disk');
    else if (/^(chmod|chown|chgrp)$/.test(x) && has(/^-\w*R|^--recursive$/)) { const t = rest.at(-1) || '.', abs = path.resolve(dir, t); add(abs === '/' || abs === home || SYSTEM.test(abs) ? 'critical' : 'careful', `Changes the rights of everything under ${t}, with no undo`); }
    else if (/^(kill|pkill|killall)$/.test(x)) { const every = x === 'kill' && args.length > 1 && args.at(-1) === '-1'; add(every ? 'critical' : 'careful', every ? 'Stops every program you have running' : 'Stops running programs'); } else if (/^(shutdown|reboot|halt|poweroff)$/.test(x)) add('danger', 'Turns the computer off or restarts it'); else if (x === 'crontab' && has(/^-r$/)) add('danger', 'Deletes all scheduled jobs');
    else if (x === 'git') {
      const g = [...args]; let at = dir; while (/^-/.test(g[0] || '')) { if (g[0] === '-C') at = path.resolve(dir, g[1] || '.'); g.splice(0, /^-[Cc]$/.test(g[0]) ? 2 : 1); } const [s, ...ga] = g, h = (r) => ga.some((y) => r.test(y)), git = (...z) => { const r = spawnSync('git', ['-C', at, ...z], { encoding: 'utf8', maxBuffer: 1 << 26 }); return r.status === 0 ? r.stdout.split('\n').filter(Boolean) : null; };
      if (s === 'push') { const br = ga.filter((y) => !/^-/.test(y))[1] || git('branch', '--show-current')?.[0] || '', main = /(^|[:+/])(main|master|production|release)$/.test(br), nm = br.replace(/^[+:]/, '') || 'a branch'; if (h(/^--mirror$/)) add('critical', 'Makes the remote the same as here, deleting every branch and tag you do not have'); else if (h(/^(-d|--delete)$/) || /^:/.test(br)) add('danger', `Deletes ${nm} on the remote`); else if (h(/^(-\w*f\w*|--force)$/) || /^\+/.test(br)) add(main ? 'critical' : 'danger', `Rewrites ${nm} on the remote. Commits that others pushed there are lost. --force-with-lease is safer`); else if (h(/^--force-with-lease/)) add(main ? 'danger' : 'careful', `Rewrites ${nm} on the remote, unless someone pushed since`); else add('careful', `Sends commits to the remote (${nm})`); }
      else if (s === 'reset' && h(/^--hard$/)) { const n = git('status', '--porcelain', '-uno'); add(n && !n.length ? 'careful' : 'danger', n ? `Throws away uncommitted changes in ${plural(n.length, 'file')}` : 'Throws away uncommitted changes'); } else if (s === 'clean' && h(/^-\w*f|^--force$/) && !h(/^-[a-z]*n|^--dry-run$/)) { const n = git('clean', '-n', ...ga.map((y) => (/^-\w+$/.test(y) ? y.replace(/f/g, '') : y)).filter((y) => y !== '-' && y !== '--force')); add('danger', `Deletes ${n ? plural(n.length, 'untracked item') : 'untracked files'}${h(/^-\w*x/) ? ', ignored files like .env too' : ''}, with no way back`); }
      else if ((s === 'checkout' && h(/^(--|\.|-f)$/)) || (s === 'restore' && !h(/^--staged$/))) { const n = git('diff', '--name-only'); add(n && !n.length ? 'safe' : 'danger', n ? `Can throw away uncommitted changes (${plural(n.length, 'changed file')} here)` : 'Throws away uncommitted changes'); } else if (s === 'branch' && h(/^-D$/)) add('careful', 'Deletes a branch even when its commits are nowhere else'); else if (s === 'stash' && h(/^(drop|clear)$/)) add('danger', 'Deletes stashed work'); else if (/^filter-(branch|repo)$/.test(s || '') || (s === 'reflog' && h(/^expire$/)) || (s === 'gc' && h(/^--prune=now$/))) add('danger', 'Rewrites history or removes the copies git keeps for undo');
    } else if (DB.test(x)) { const q = `${line} ${doc || ''} ${c.from ? c.from.words.join(' ') : ''}`; if (/\b(drop\s+(table|database|schema)|truncate\s+|dropDatabase|flush(all|db)|db:(drop|reset)|migrate:(fresh|reset)|migrate reset|db reset)\b/i.test(q)) add('critical', 'Deletes tables or a whole database'); else if (/\bdelete\s+from\b|\bupdate\s+\S+\s+set\b/i.test(q) && !/\bwhere\b/i.test(q)) add('critical', 'Changes or deletes every row, because there is no WHERE'); else if (/\b(delete|update|insert|alter)\b/i.test(q)) add('danger', 'Changes data in a database'); }
    if (/^(terraform|tofu|pulumi)$/.test(x) && has(/^(destroy|apply|up)$/)) add(has(/^destroy$/) ? 'critical' : 'danger', has(/^destroy$/) ? 'Destroys cloud resources' : 'Changes cloud resources'); if (/^(kubectl|helm)$/.test(x) && has(/^(delete|uninstall|drain)$/)) add(has(/^(namespace|ns|--all|-A)$/) ? 'critical' : 'danger', 'Deletes things from a cluster');
    if (CLOUD.test(x) && has(/^(rm|rb|remove|delete|destroy|terminate-\w+|delete-[\w-]+|apps:destroy)$/)) add(has(/^(--recursive|--force|rb|--all|--yes|-r|repo|projects?|apps:destroy|delete-(bucket|db-\w+|stack|table))$/) ? 'critical' : 'danger', 'Deletes something online'); if (/^(docker|podman)$/.test(x)) { const v = /\bvolume\s+(rm|prune)\b|--volumes\b|\bdown\b.*\s-v\b/.test(line); if (v) add('danger', 'Deletes volumes, which is where databases keep their data'); else if (/\bprune\b/.test(line)) add('careful', 'Deletes unused images and containers'); }
    if (/^(npm|pnpm|yarn|bun|cargo|gem|twine|uv|poetry)$/.test(x)) { if (has(/^unpublish$/)) add('critical', 'Removes a published package that others may depend on'); else if (has(/^(publish|push|upload)$/) && !has(/^--dry-run$/)) add('danger', 'Publishes a package for everyone. A version number cannot be used again'); }
    if (/^(curl|wget|http|nc|ncat|scp|rsync)$/.test(x)) { if ((has(/^(-X|--request)$/) && has(/^DELETE$/i)) || has(/^-XDELETE$/i)) add('danger', 'Asks a server to delete something'); if ([...args.map((s) => s.replace(/^@|^[\w-]+=@/, '')), ...(c.from?.words || [])].some((s) => SECRET.test(s))) add('critical', 'Sends a file that usually holds keys'); if (x === 'rsync' && has(/^--delete/)) add('danger', `Deletes files in ${rest.at(-1)} that are not in the source`); }
    if (/^(python3?|node|ruby|perl|php|deno|bun)$/.test(x)) { const k = args.findIndex((s) => /^-(c|e|r)$|^--eval$/.test(s)), code = k >= 0 ? args[k + 1] || '' : doc || ''; if (/rmtree|rmSync|rm_rf|unlink|os\.remove|fs\.rm\b|rimraf/.test(code)) add('danger', 'Deletes files from inside a script'); if (fromWeb && (!rest.length || rest[0] === '-')) add('critical', LAUNCH); } if (x === 'truncate' || (x === 'tee' && !has(/^-a|^--append$/))) for (const t of rest.filter((s) => !/^\d|^\/dev\//.test(s))) over(t, 'everything in '); if (x === 'sed' && has(/^-\w*i|^--in-place/)) add('careful', 'Changes files in place');
  }
  const level = LV[Math.max(0, ...out.map((f) => rank(f.level)))]; return { level, findings: out.filter((f, i) => out.findIndex((g) => g.msg === f.msg) === i).sort((p, q) => rank(q.level) - rank(p.level)) };
}
await runCli(import.meta.url, HELP, { hook: 'bool', deny: 'bool', cwd: 'str' }, (o) => {
  if (o.hook) { let j; try { j = JSON.parse(readText('-')); } catch { return { text: '' }; } const cmd = j.tool_input?.command; if (!cmd) return { text: '' }; const r = judge(cmd, j.cwd || process.cwd()), i = rank(r.level); if (i < 2) return { text: '' }; return { text: JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: i === 3 && o.deny ? 'deny' : 'ask', permissionDecisionReason: `blast-radius: ${r.level}. ${r.findings.filter((f) => rank(f.level) >= 2).map((f) => f.msg).join('. ')}` } }) }; }
  const cmd = o._.length ? o._.join(' ') : readText('-'); if (!cmd.trim()) throw new Usage('Give a command, in quotes'); const r = judge(cmd, path.resolve(o.cwd || '.')); return { text: [r.level.toUpperCase(), ...r.findings.map((f) => `  ${f.level.padEnd(8)} ${f.msg}`), ...(r.findings.length ? [] : ['  Nothing here is known to delete, replace or publish anything.'])].join('\n'), json: r, code: rank(r.level) >= 2 ? 1 : 0 };
});
