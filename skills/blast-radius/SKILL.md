---
name: blast-radius
description: "Says what a shell command can destroy, counted on the real files: how many it deletes, how many are not saved in git, whether it rewrites a shared branch, drops a table or leaks keys. Use before running any command that deletes, overwrites, force pushes, publishes or changes a database, and to set up a safety hook for Claude Code."
license: MIT
compatibility: Needs Node.js 18 or newer
---

# blast-radius

`scripts/blast-radius.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Run `node scripts/blast-radius.mjs "the command"`. It only reads the command. It never runs it.
2. Safe or careful: go on. Danger or critical: show the person the finding and wait for their yes.
3. To check every command by itself in Claude Code, add this to `.claude/settings.json`, with the full path of this folder:

   ```json
   {"hooks": {"PreToolUse": [{"matcher": "Bash", "hooks": [{"type": "command", "command": "node /path/to/blast-radius/scripts/blast-radius.mjs --hook"}]}]}}
   ```

## Reading the result

The count of files "not saved in git" is what you would lose for good.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- As a hook it costs no tokens until something is risky.
- It replaces a long list of "never run this" rules in your instruction file.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

It cannot see inside a script that a command starts, and shell has endless ways to say the same thing. It is a second pair of eyes, not a sandbox.
