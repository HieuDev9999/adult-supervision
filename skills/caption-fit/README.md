# caption-fit

**Captions people can finish reading.**

Turns speech-to-text output into captions people can read: good line breaks, enough time on screen, and karaoke timing for short videos.

```console
$ caption-fit words.json --style web
1
00:00:00,200 --> 00:00:04,370
So the first thing you notice about
the kitchen is that it faces east.

2
00:00:05,070 --> 00:00:07,000
Morning light, every single day.

3
00:00:07,700 --> 00:00:10,320
We kept the old tiles because,
honestly,

4
00:00:10,360 --> 00:00:12,270
you can't buy that green anymore.
```

That is real output. The files are in [`examples/caption-fit`](../../examples/caption-fit).

## Try it

```sh
npx github:HieuDev9999/adult-supervision caption-fit --help
```

Or copy `scripts/caption-fit.mjs` anywhere. It is one file and needs nothing but Node.js 18.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill caption-fit
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

It does not correct words that were heard wrong.

Part of [adult-supervision](../../README.md). MIT license.
