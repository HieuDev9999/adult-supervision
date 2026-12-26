# voice-match

**Does this sound like you, or like everyone?**

Measures how a person writes from their own texts, gives the model a short brief for that voice, and scores a draft against it.

```console
$ voice-match guide --voice voice.json
Write in this person's voice. Measured from 508 of their words:
- Sentences average 7 words, and vary a lot in length. 55% are 6 words or fewer.
- No dashes.
- No exclamation marks.
- Uses commas (about 6.1 per 100 words).
- Uses contractions.
- Often starts sentences with: i, hi, the, rosa, we.
- No stock phrases. Keep their facts, and invent none.
```

```console
$ voice-match check draft.md --voice voice.json
1 of 100. It does not sound like you.

  letters in a word: you 3.8, draft 5.8. Try plainer, shorter words.
  words in a sentence: you 7.1, draft 23. Try shorter sentences.
  short sentences (6 words or fewer), %: you 55, draft 0.0. Try some very short sentences.
  contractions per 100 words: you 7.3, draft 0.0. Try more contractions.
  I and my per 100 words: you 6.4, draft 1.4. Try more "I".

  Stock words that are not among yours: seamlessly, crucial, moreover, comprehensive
  Too long for you (24 words): The installation required careful measurement, thoughtful planning, and precise ...
  Too long for you (26 words): Going forward, it would be greatly appreciated if you could provide the necessar...
```

That is real output. The files are in [`examples/voice-match`](../../examples/voice-match).

## Try it

```sh
npx github:HieuDev9999/adult-supervision voice-match --help
```

Or copy `scripts/voice-match.mjs` anywhere. It is one file and needs nothing but Node.js 18.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill voice-match
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

It measures habits, not ideas, and it cannot prove who wrote something. On pieces of 150 words from 22 open source READMEs, it gave 60 or more to 17 of 22 pieces from the same README, but also to about half of the pieces from other ones. Use it on your own voice, or with permission.

Part of [adult-supervision](../../README.md). MIT license.
