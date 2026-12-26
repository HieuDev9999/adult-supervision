# storyboard-sheet

**See the whole film on one page before you pay for a second of it.**

Turns a shot list into a storyboard page that prints well, with drawn frames for shots that have no picture yet.

```console
$ storyboard-sheet shots.json --out board.html
6 shots on the sheet. Wrote board.html.
```

That is real output. The files are in [`examples/storyboard-sheet`](../../examples/storyboard-sheet).

## Try it

```sh
npx github:HieuDev9999/adult-supervision storyboard-sheet --help
```

Or copy `scripts/storyboard-sheet.mjs` anywhere. It is one file and needs nothing but Node.js 18.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill storyboard-sheet
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

The sketches show size, movement and light. They are not art.

Part of [adult-supervision](../../README.md). MIT license.
