// What has to be true for all 30 tools.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { TOOLS, GROUPS } from '../tools/catalog.mjs';
import { root, file, run, load, folder } from './helper.mjs';

const { checkSkill } = await load('skill-port');
const { auditText } = await load('skill-audit');
const node = (...args) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8' });

test('there are 30 tools, each in a known group', () => {
  assert.equal(TOOLS.length, 30);
  assert.equal(new Set(TOOLS.map((t) => t.name)).size, 30);
  for (const t of TOOLS) assert.ok(GROUPS[t.group], t.name);
  assert.deepEqual(fs.readdirSync(path.join(root, 'skills')).sort(), TOOLS.map((t) => t.name).sort());
});

test('shared code and generated pages are up to date', () => {
  const s = node('tools/sync.mjs', '--check');
  assert.equal(s.status, 0, s.stdout + s.stderr);
  const b = node('tools/build.mjs', '--check');
  assert.equal(b.status, 0, b.stdout + b.stderr);
});

for (const t of TOOLS) {
  test(`${t.name}: skill file follows the standard`, () => {
    const s = checkSkill(path.join(root, 'skills', t.name));
    assert.deepEqual(s.errors, []);
    assert.deepEqual(s.warnings, []);
    assert.ok(s.tokens < 1000, `${s.tokens} tokens`);
    assert.match(s.body, /## Saving tokens/);
  });

  test(`${t.name}: --help works and every option in it is real`, () => {
    const h = run(t.name, ['--help']);
    assert.equal(h.code, 0, h.err);
    assert.match(h.out, new RegExp(`^${t.name}: `));
    assert.match(h.out, /--json/);
    const src = fs.readFileSync(file(t.name), 'utf8');
    const own = h.out.replace(/"[^"]*"/g, '');
    for (const m of own.matchAll(/^ {2}--([a-z][\w-]*)/gm)) assert.ok(m[1] === 'json' || new RegExp(`['"]?${m[1]}['"]?: '`).test(src), `--${m[1]}`);
  });

  test(`${t.name}: a wrong option is refused with a message, not a crash`, () => {
    const r = run(t.name, ['--no-such-option']);
    assert.equal(r.code, 2);
    assert.match(r.err, /no-such-option/);
    assert.doesNotMatch(r.err, /\n\s+at .*\.mjs:\d+/);
  });

  test(`${t.name}: a missing file is refused with a message, not a crash`, () => {
    const args = { 'attempt-ledger': ['nope'], 'blast-radius': [''], 'caption-fit': ['nope.json'], 'model-router': ['report', '--file', 'nope.json'], 'palette-forge': ['not-a-colour'], 'context-pack': ['q', 'nope-folder'], 'voice-match': ['check', 'nope.md', '--voice', 'nope.json'], 'skill-port': ['check', 'nope'], 'pixel-diff': ['a.png', 'b.png'] }[t.name] || ['nope-file'];
    const r = run(t.name, args, { cwd: folder() });
    assert.equal(r.code, 2, r.out + r.err);
    assert.ok(r.err.trim());
    assert.doesNotMatch(r.err, /\n\s+at .*\.mjs:\d+/);
  });

  test(`${t.name}: is one file that needs no packages`, () => {
    const src = fs.readFileSync(file(t.name), 'utf8');
    for (const m of src.matchAll(/^import .* from '([^']+)'/gm)) assert.match(m[1], /^node:/);
    const alone = folder({ 'x.mjs': src });
    const r = spawnSync(process.execPath, [path.join(alone, 'x.mjs'), '--help'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  });

  test(`${t.name}: skill page passes our own audit`, () => {
    const text = fs.readFileSync(path.join(root, 'skills', t.name, 'SKILL.md'), 'utf8');
    assert.deepEqual(auditText('SKILL.md', text).filter((f) => f.level === 'high'), []);
  });
}

test('the main command runs tools, lists them and passes exit codes on', () => {
  const cli = path.join(root, 'bin', 'adult-supervision.mjs');
  const list = node(cli);
  assert.equal(list.status, 0);
  for (const t of TOOLS) assert.ok(list.stdout.includes(t.name));
  assert.equal(node(cli, 'contrast-fix', '--fg', '#777', '--bg', '#fff').status, 1);
  assert.equal(node(cli, 'contrast-fix', '--fg', '#000', '--bg', '#fff').status, 0);
  const wrong = node(cli, 'contrast');
  assert.equal(wrong.status, 2);
  assert.match(wrong.stderr, /Did you mean contrast-fix/);
});

test('marketplace file names real folders and covers every tool', () => {
  const m = JSON.parse(fs.readFileSync(path.join(root, '.claude-plugin/marketplace.json'), 'utf8'));
  assert.equal(m.plugins[0].skills.length, 30);
  assert.equal(m.plugins.slice(1).reduce((n, p) => n + p.skills.length, 0), 30);
  for (const p of m.plugins) for (const s of p.skills) assert.ok(fs.existsSync(path.join(root, s, 'SKILL.md')), s);
});

test('links inside the pages lead somewhere', () => {
  const pages = ['README.md', 'docs/save-tokens.md', ...TOOLS.map((t) => `skills/${t.name}/README.md`)];
  for (const p of pages) for (const m of fs.readFileSync(path.join(root, p), 'utf8').matchAll(/\]\((?!https?:|#)([^)\s]+)\)|src="(?!https?:)([^"]+)"/g)) assert.ok(fs.existsSync(path.resolve(root, path.dirname(p), m[1] || m[2])), `${p}: ${m[1] || m[2]}`);
});

test('no file holds a private path, an address or a key', () => {
  const files = spawnSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).stdout.split('\n').filter(Boolean);
  for (const f of files.length ? files : ['README.md']) {
    if (/\.(png|wav)$/.test(f) || !fs.existsSync(path.join(root, f))) continue;
    const s = fs.readFileSync(path.join(root, f), 'utf8');
    for (const m of s.matchAll(/[\w.+-]+@[\w-]+\.[a-z]{2,}/gi)) assert.match(m[0], /example\.com$|^git@github/, `${f}: ${m[0]}`);
    assert.doesNotMatch(s, new RegExp(['/home', 'user', 'oss'].join('/')), f);
  }
});

test('a slow pipe is read to the end', () => {
  const r = spawnSync('sh', ['-c', `(sleep 0.3; printf '{"a": 1,'; sleep 0.3; printf '}') | "$NODE" "$TOOL" --compact`], { encoding: 'utf8', env: { ...process.env, NODE: process.execPath, TOOL: file('json-mender') } });
  assert.equal(r.stdout.trim(), '{"a":1}', r.stderr);
});

test('git tools do not hang when an agent leaves standard input open', async () => {
  const { spawn } = await import('node:child_process');
  for (const t of ['test-guard', 'diff-risk']) {
    const c = spawn(process.execPath, [file(t)], { cwd: folder(), stdio: ['pipe', 'ignore', 'ignore'] });
    const code = await new Promise((ok) => { const k = setTimeout(() => { c.kill(); ok('hung'); }, 8000); c.on('close', (x) => { clearTimeout(k); ok(x); }); });
    assert.equal(code, 2, t);
  }
});
