# beat-cut

**Cuts that land on the beat, without listening to it 40 times.**

Finds the tempo and beats in a music track and lays out cuts on them, on whole frames.

```console
$ beat-cut song.wav --every 4 --length 12
112 BPM, 23 beats in 12.0s.

shot      in     out  length  frames
   1   0.000   2.300   2.300      69
   2   2.300   4.433   2.133      64
   3   4.433   6.600   2.167      65
   4   6.600   8.733   2.133      64
   5   8.733  10.867   2.133      64
   6  10.867  12.000   1.133      34
```

That is real output. The files are in [`examples/beat-cut`](../../examples/beat-cut).

## Try it

```sh
npx github:HieuDev9999/adult-supervision beat-cut --help
```

Or copy `scripts/beat-cut.mjs` anywhere. It is one file and needs nothing but Node.js 18, plus ffmpeg for video.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill beat-cut
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

It is made for steady music. Rubato, free jazz and speech have no grid to find. Formats other than WAV need ffmpeg.

Part of [adult-supervision](../../README.md). MIT license.
