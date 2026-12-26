---
name: voice-match
description: "Measures how a person writes from their own texts, gives the model a short brief for that voice, and scores a draft against it. Use when drafting emails, posts or scripts in someone's name, or when a draft sounds like AI."
license: MIT
compatibility: Needs Node.js 18 or newer
---

# voice-match

`scripts/voice-match.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Learn once: `node scripts/voice-match.mjs learn my-texts/*.txt --out voice.json`. Use only the person's own writing.
2. Before drafting, run `node scripts/voice-match.mjs guide --voice voice.json` and follow it.
3. Check the draft with `node scripts/voice-match.mjs check draft.md --voice voice.json` and change what it names.

## Reading the result

A low score is a clear sign. A high one only means that nothing stands out. The list of differences is more useful than the number.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- The guide is a few lines. It takes the place of pasting in old emails with every request.
- Check by script and send back only the lines that are off.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

It measures habits, not ideas, and it cannot prove who wrote something. On pieces of 150 words from 22 open source READMEs, it gave 60 or more to 17 of 22 pieces from the same README, but also to about half of the pieces from other ones. Use it on your own voice, or with permission.
