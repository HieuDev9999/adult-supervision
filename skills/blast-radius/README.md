# blast-radius

**Know what a command will destroy before your agent runs it.**

Says what a shell command can destroy, counted on the real files: how many it deletes, how many are not saved in git, whether it rewrites a shared branch, drops a table or leaks keys.

```console
$ blast-radius "git push --force origin main"
CRITICAL
  critical Rewrites main on the remote. Commits that others pushed there are lost. --force-with-lease is safer
```

```console
$ blast-radius "psql -c 'DELETE FROM users'"
CRITICAL
  critical Changes or deletes every row, because there is no WHERE
```

```console
$ blast-radius "npm test && git status"
SAFE
  Nothing here is known to delete, replace or publish anything.
```

That is real output. The files are in [`examples/blast-radius`](../../examples/blast-radius).

## Try it

```sh
npx github:HieuDev9999/adult-supervision blast-radius --help
```

Or copy `scripts/blast-radius.mjs` anywhere. It is one file and needs nothing but Node.js 18.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill blast-radius
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

It cannot see inside a script that a command starts, and shell has endless ways to say the same thing. It is a second pair of eyes, not a sandbox.

Part of [adult-supervision](../../README.md). MIT license.
