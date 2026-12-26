# token-mine

**Your codebase already has a design system. It is just hiding.**

Reads the colours, spacing, radii, type sizes and shadows that a codebase really uses, finds near duplicates, and writes design tokens.

```console
$ token-mine app.css
1 file read.

Colours: 7 different, 4 after merging near-identical ones.
  #1b1c1e  x3  absorbs #1b1c1f, #1c1c1e
  #ffffff  x2
  #e3e1dc  x2
  #c2410c  x2  absorbs #c2420d

Spacing: 5 values. A 8px grid explains 92% of uses.
  off the grid: 17px x1 (app.css:7)

Font sizes: 14px x2, 16px x2, 24px x1

Radii: 8px x4, 9px x1
```

That is real output. The files are in [`examples/token-mine`](../../examples/token-mine).

## Try it

```sh
npx github:HieuDev9999/adult-supervision token-mine --help
```

Or copy `scripts/token-mine.mjs` anywhere. It is one file and needs nothing but Node.js 18.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill token-mine
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

It reads CSS and style-like values in source files. Values worked out at run time are not seen.

Part of [adult-supervision](../../README.md). MIT license.
