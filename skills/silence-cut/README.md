# silence-cut

**Jump cuts for people who say "um" for a living.**

Finds the dead air in a talking video or voice recording and builds the jump cuts, as a finished file or an edit list.

```console
$ silence-cut talk.wav
  1  00:00:00.667  00:00:03.533  2.87s
  2  00:00:04.967  00:00:10.467  5.50s
  3  00:00:12.433  00:00:14.067  1.63s

Keeps 10.0s of 14.8s, 3 pieces. Removes 4.8s (33%). Silence level -41 dB.
```

That is real output. The files are in [`examples/silence-cut`](../../examples/silence-cut).

## Try it

```sh
npx github:HieuDev9999/adult-supervision silence-cut --help
```

Or copy `scripts/silence-cut.mjs` anywhere. It is one file and needs nothing but Node.js 18, plus ffmpeg for video.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill silence-cut
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

It hears loudness, not words, so it leaves "um" in when it is as loud as speech.

Part of [adult-supervision](../../README.md). MIT license.
