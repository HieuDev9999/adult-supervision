---
name: mcp-lint
description: "Shows what a set of MCP tools costs in tokens on every message, which ones a model will mix up, and which schemas model APIs refuse. Use when adding or building an MCP server, when a model picks the wrong tool, or when sessions start expensive."
license: MIT
compatibility: Needs Node.js 18 or newer
---

# mcp-lint

`scripts/mcp-lint.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Run `node scripts/mcp-lint.mjs --run "npx -y your-server"`, or give it a saved tools/list answer.
2. Turn off the servers and tools you do not use.
3. If you build the server, fix the errors, then the pairs that are easy to mix up.

## Reading the result

The number at the top is sent on every message, whether a tool is used or not, unless your client loads tools on demand.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- Check a tool call with `--call` before it goes out. A refused call costs a full turn.
- Often one small script does the job of a server with thirty tools.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

Token counts are estimates. `--run` starts the command you give, so use it only for a server you trust.
