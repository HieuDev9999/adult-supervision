# session-autopsy

**Find out where your tokens went. You will not like it.**

Reads finished Claude Code or Codex sessions on this computer and shows where the tokens went: huge outputs, files read again and again, failing commands repeated.

```console
$ session-autopsy session.jsonl
Claude Code session, 9 tool calls.
Tokens: 23k new input, 279k read from cache, 1k written. Longest prompt 44k.

tool                 calls  failed  output tokens
Bash                     5       3          15698
Read                     3       0           3260
Edit                     1       0              6

1. 4 outputs over 2500 tokens stayed in the conversation. About 49k tokens carried
     npm test: 3923 tokens, carried 31k
     npm test: 3923 tokens, carried 24k
     npm test: 3923 tokens, carried 12k
     npm test: 3922 tokens, carried 4k
2. Ran a failing command again with nothing changed in between. About 35k tokens carried
     npm test (3x)
3. Read the same unchanged file again, 1 time. About 7k tokens carried
     /work/shop/src/checkout/total.ts (2x)

Run again with --rules for lines to add to your rules file.
```

That is real output. The files are in [`examples/session-autopsy`](../../examples/session-autopsy).

## Try it

```sh
npx github:HieuDev9999/adult-supervision session-autopsy --help
```

Or copy `scripts/session-autopsy.mjs` anywhere. It is one file and needs nothing but Node.js 18.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill session-autopsy
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

It reads log files whose format the makers can change. Token counts for outputs are estimates.

Part of [adult-supervision](../../README.md). MIT license.
