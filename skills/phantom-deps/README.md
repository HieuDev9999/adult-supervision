# phantom-deps

**That package your AI just imported? It does not exist.**

Finds imports of packages that are not declared, and names that look invented or misspelled, in JavaScript, TypeScript and Python.

```console
$ phantom-deps .
npm  lodahs
     not declared, used 1 time; one letter away from "lodash"
     src/server.js:4
npm  express-smart-throttle
     not declared, used 1 time
     src/server.js:3
2 packages to look at in 1 file. Add --online to ask the registries.
```

That is real output. The files are in [`examples/phantom-deps`](../../examples/phantom-deps).

## Try it

```sh
npx github:HieuDev9999/adult-supervision phantom-deps --help
```

Or copy `scripts/phantom-deps.mjs` anywhere. It is one file and needs nothing but Node.js 18.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill phantom-deps
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

Imports built from strings at run time are not seen.

Part of [adult-supervision](../../README.md). MIT license.
