# attempt-ledger

**So tomorrow's session stops retrying yesterday's bad idea.**

Remembers what was already tried on a problem, so the next session does not try it again.

```console
$ attempt-ledger check "clear the session cookie when logging out"
Something like this already failed:
100% alike  failed  2026-12-20  clear the session cookie on logout
        because: the cookie is httpOnly, so the page cannot clear it
        files: src/auth.js

Only try it again if the reason above no longer holds.
```

```console
$ attempt-ledger brief
What was already tried. Do not repeat a failed attempt unless its reason no longer holds.

stop the double redirect after login  (solved)
  worked  2026-12-21  check the token once in the router and not again in the page guard
          because: both checks sent the user to /login
          files: src/router.js, src/guard.js
```

That is real output. The files are in [`examples/attempt-ledger`](../../examples/attempt-ledger).

## Try it

```sh
npx github:HieuDev9999/adult-supervision attempt-ledger --help
```

Or copy `scripts/attempt-ledger.mjs` anywhere. It is one file and needs nothing but Node.js 18.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill attempt-ledger
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

Similar attempts are found by words, so describe the change and not your mood.

Part of [adult-supervision](../../README.md). MIT license.
