---
name: session-autopsy
description: "Reads finished Claude Code or Codex sessions on this computer and shows where the tokens went: huge outputs, files read again and again, failing commands repeated. Use when a session was slow, expensive or hit a limit, and to improve a rules file."
license: MIT
compatibility: Needs Node.js 18 or newer
---

# session-autopsy

`scripts/session-autopsy.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Run `node scripts/session-autopsy.mjs` for the newest session, or `node scripts/session-autopsy.mjs --last 10`.
2. Look at the first finding. It is the most expensive one.
3. Run it with `--rules` and add those lines to your rules file.

## Reading the result

"Carried" counts an output once for every later step that had to read it again. That is why an early mistake costs the most.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- It reads the logs with code, so looking back costs nothing.
- Pair it with log-distill, which takes care of the most common finding.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

It reads log files whose format the makers can change. Token counts for outputs are estimates.
