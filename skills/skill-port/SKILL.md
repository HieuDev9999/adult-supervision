---
name: skill-port
description: "Checks an agent skill against the shared standard and copies it to Claude Code, Codex, Gemini CLI, Antigravity, Cursor, Copilot, Windsurf and ChatGPT in the shape each expects. Use when a skill does not load, when writing a new skill, or when moving skills between tools."
license: MIT
compatibility: Needs Node.js 18 or newer
---

# skill-port

`scripts/skill-port.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Run `node scripts/skill-port.mjs check skills/my-skill` and fix the errors.
2. Run `node scripts/skill-port.mjs sync skills --to claude,codex,gemini`. Add `--dry` to look first.
3. Change the original and sync again. Files that you edited by hand in the copies are left alone.

## Reading the result

An error means that some tool will not load the skill. A note means that it loads, but not as well as it could.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- One short skill that loads when it is needed is cheaper than the same text in a rules file that loads every time.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

It checks form. Whether a skill helps is for you to try.
