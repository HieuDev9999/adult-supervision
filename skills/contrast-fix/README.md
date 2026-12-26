# contrast-fix

**Grey text on grey, fixed with maths.**

Finds text and background pairs that fail WCAG contrast and computes the nearest colour that passes.

```console
$ contrast-fix app.css
app.css:1  .note
  FAIL 2.64:1 (needs 4.5)  #9aa0a6 on #ffffff  ->  text #72777d
app.css:2  .badge
  FAIL 2.14:1 (needs 4.5)  #ffffff on #f59e0b  ->  background #a76900
3 pairs checked, 2 failing.
```

```console
$ contrast-fix --fg "#8a8f98" --bg "#ffffff"
FAIL 3.24:1 (needs 4.5)  #8a8f98 on #ffffff  ->  text #727780
```

That is real output. The files are in [`examples/contrast-fix`](../../examples/contrast-fix).

## Try it

```sh
npx github:HieuDev9999/adult-supervision contrast-fix --help
```

Or copy `scripts/contrast-fix.mjs` anywhere. It is one file and needs nothing but Node.js 18.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill contrast-fix
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

It checks rules that set both colours, or one pair you name. Text over pictures needs eyes.

Part of [adult-supervision](../../README.md). MIT license.
