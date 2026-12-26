import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const file = (name) => path.join(root, 'skills', name, 'scripts', `${name}.mjs`);
export const load = (name) => import(file(name));

/** Run a tool the way a person does. */
export function run(name, args = [], { input = '', cwd = root, env = {} } = {}) {
  const r = spawnSync(process.execPath, [file(name), ...args], { input, cwd, encoding: 'utf8', env: { ...process.env, ...env }, maxBuffer: 1 << 26 });
  return { code: r.status, out: r.stdout, err: r.stderr, json: () => JSON.parse(r.stdout) };
}

/** A new folder holding the given files. */
export function folder(files = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'supervised-'));
  for (const [f, text] of Object.entries(files)) {
    const full = path.join(dir, f);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, typeof text === 'string' || Buffer.isBuffer(text) ? text : JSON.stringify(text));
  }
  return dir;
}

export const git = (dir, ...args) => spawnSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8' });

/** A git repository with one commit of the given files. */
export function repo(files) {
  const dir = folder(files);
  git(dir, 'init', '-q');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-qm', 'first');
  return dir;
}

export const has = (cmd) => !spawnSync(cmd, ['-version']).error;

/** Samples to a 16 bit mono WAV file. */
export function wav(samples, rate = 8000) {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF'); b.writeUInt32LE(36 + samples.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2));
  return b;
}
