# mcp-lint

**See what your MCP servers cost before you say hello.**

Shows what a set of MCP tools costs in tokens on every message, which ones a model will mix up, and which schemas model APIs refuse.

```console
$ mcp-lint tools.json
4 tools, about 272 tokens on every message.

    87  refund_order
    83  search orders
    62  get_user
    40  fetch_user

WARN  fetch_user  The description is only "Fetch user". Say when to use it and what comes back
WARN  fetch_user  "query" has no description
ERROR search orders  The name must be up to 64 letters, digits, _ or -, or model APIs refuse it
ERROR search orders  "since" is required but not described
ERROR search orders  states is a list with no "items", which some model APIs refuse
WARN  get_user  Easy to mix up with fetch_user. Say in each when to use the other
```

That is real output. The files are in [`examples/mcp-lint`](../../examples/mcp-lint).

## Try it

```sh
npx github:HieuDev9999/adult-supervision mcp-lint --help
```

Or copy `scripts/mcp-lint.mjs` anywhere. It is one file and needs nothing but Node.js 18.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill mcp-lint
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

Token counts are estimates. `--run` starts the command you give, so use it only for a server you trust.

Part of [adult-supervision](../../README.md). MIT license.
