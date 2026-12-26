---
name: caption-fit
description: "Turns speech-to-text output into captions people can read: good line breaks, enough time on screen, and karaoke timing for short videos. Use after Whisper or any speech service, or to repair an SRT or VTT file."
license: MIT
compatibility: Needs Node.js 18 or newer
---

# caption-fit

`scripts/caption-fit.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Get word times from your speech service. Whisper, OpenAI, Deepgram and AssemblyAI JSON all work.
2. Run `node scripts/caption-fit.mjs words.json --style web --out talk.srt`. Use `--style short --out talk.ass` for big word-by-word captions.
3. Look only at the captions it calls too fast.

## Reading the result

Letters a second is the number that decides whether people can keep up.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- No model is needed to break lines or fix times.
- To translate, send the text of the words, not the timed file, and run this again on the result.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

It does not correct words that were heard wrong.
