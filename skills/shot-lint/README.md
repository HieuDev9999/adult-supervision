# shot-lint

**Why does her jacket change colour every four seconds?**

Keeps people, places and light the same across a list of AI video or image prompts, by locking the wording in a "bible" and checking each shot against it.

```console
$ shot-lint shots.json
ERROR shot 2  "Mai" is written by hand. Use {mai} so the look stays the same
WARN  shot 3  2 camera moves in one shot (pull back, pan). Models usually follow one
ERROR shot 3  12s is over the 8s limit. Split it into 2 shots
WARN  shot 3  "no people outside" often makes the thing appear. Say what is there instead
ERROR shot 3  Same scene as shot 2, but the time changed from morning to night
3 shots, 19s in total. 3 errors, 2 warnings.
```

That is real output. The files are in [`examples/shot-lint`](../../examples/shot-lint).

## Try it

```sh
npx github:HieuDev9999/adult-supervision shot-lint --help
```

Or copy `scripts/shot-lint.mjs` anywhere. It is one file and needs nothing but Node.js 18.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill shot-lint
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

The same words do not promise the same face. Use reference pictures too where your video model takes them.

Part of [adult-supervision](../../README.md). MIT license.
