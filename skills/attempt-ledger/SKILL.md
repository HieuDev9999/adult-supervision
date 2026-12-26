---
name: attempt-ledger
description: "Remembers what was already tried on a problem, so the next session does not try it again. Use when a fix fails, before trying a new fix for a stubborn bug, and at the start of a session that continues old work."
license: MIT
compatibility: Needs Node.js 18 or newer
---

# attempt-ledger

`scripts/attempt-ledger.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Before a fix, run `node scripts/attempt-ledger.mjs check "what you are about to try"`. Exit code 1 means something like it failed before.
2. After it, run `node scripts/attempt-ledger.mjs add --goal "..." --tried "..." --result failed --why "..."`.
3. At the start of a new session, run `node scripts/attempt-ledger.mjs brief` and read that in place of the old conversation.

## Reading the result

The "why" is what helps later. "It did not work" teaches nothing.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- A brief of a few lines takes the place of a long history.
- Hand the brief to a stronger model when a smaller one is stuck, so it starts where the other stopped.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

Similar attempts are found by words, so describe the change and not your mood.
