---
name: skill-audit
description: "Reads a skill, plugin or rules file from a stranger before an agent does, and finds invisible text, hidden orders, commands that send keys or files away, downloads that run at once, and settings changes. Use before installing any skill, plugin, MCP config or rules file from the internet."
license: MIT
compatibility: Needs Node.js 18 or newer
---

# skill-audit

`scripts/skill-audit.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Download the skill without installing it.
2. Run `node scripts/skill-audit.mjs path/to/skill`.
3. Do not install it while a high finding is unexplained. Read those lines yourself, as text.

## Reading the result

A security tool that lists bad patterns will match itself. This one does too. Look at what the line does.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- It needs no model. That is also safer, because a hidden order cannot talk to a script.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

A clean result means that none of these patterns were found. It does not prove that a skill is safe.
