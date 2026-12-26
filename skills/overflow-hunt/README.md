# overflow-hunt

**Finds the sideways scroll before your phone does.**

Finds the CSS that will push a page sideways on a phone, without a browser.

```console
$ overflow-hunt app.css
app.css:2  .card
  width: 100% plus 48px of padding is wider than its parent, unless a reset sets border-box
  at 320, 390px. Fix: add box-sizing: border-box
app.css:3  .grid
  the columns need at least 708px on a 320px screen
  at 320, 390px. Fix: use repeat(auto-fit, minmax(min(100%, 280px), 1fr)), or fewer columns in a phone query
app.css:4  .menu
  width: 100vw is 360px with its padding on a 320px screen
  at 320, 390, 768px. Fix: use width: 100%
1 file checked at 320, 390, 768px, 3 risks found.
```

That is real output. The files are in [`examples/overflow-hunt`](../../examples/overflow-hunt).

## Try it

```sh
npx github:HieuDev9999/adult-supervision overflow-hunt --help
```

Or copy `scripts/overflow-hunt.mjs` anywhere. It is one file and needs nothing but Node.js 18.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill overflow-hunt
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

It reads CSS, not the page. Text that cannot wrap and widths set by scripts can still overflow.

Part of [adult-supervision](../../README.md). MIT license.
