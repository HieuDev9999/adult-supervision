# svg-doctor

**For SVGs drawn by something that cannot see.**

Checks SVG that a model wrote and fixes what is safe to fix: broken markup, missing viewBox, duplicate ids, gradients that point nowhere, shapes off the canvas, scripts and remote files.

```console
$ svg-doctor badge.svg
badge.svg
  line 1  No viewBox, so it cannot scale  [fixable]
  line 1  No title, so screen readers cannot name it  [fixable]
  line 3  Points at #gradient, which does not exist
  line 4  id "ring" is used twice (first on line 3)
  line 4  <path> paints nothing
  line 5  <circle> is drawn outside the canvas (248, 48, 272, 72)
1 file checked, 6 problems.
```

That is real output. The files are in [`examples/svg-doctor`](../../examples/svg-doctor).

## Try it

```sh
npx github:HieuDev9999/adult-supervision svg-doctor --help
```

Or copy `scripts/svg-doctor.mjs` anywhere. It is one file and needs nothing but Node.js 18.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill svg-doctor
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

It checks that a drawing is sound, not that it looks good.

Part of [adult-supervision](../../README.md). MIT license.
