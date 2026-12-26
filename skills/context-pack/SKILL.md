---
name: context-pack
description: "Collects the files that answer one question, within a token budget, as one text for any chat model. Use before asking ChatGPT, Gemini or Claude on the web about a repository, or to brief a strong model without letting it read the whole project."
license: MIT
compatibility: Needs Node.js 18 or newer
---

# context-pack

`scripts/context-pack.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Run `node scripts/context-pack.mjs "the question in plain words" . --list` to see what it would pick and why.
2. Force in what is missing with `--include path/a.ts,path/b.ts`. Set the size with `--budget`.
3. Run it with `--out pack.md` and give that file to the model together with the question.

## Reading the result

"excerpt" and "outline" mean the model sees only part of that file, with line numbers, and the pack says so.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- Use it to ask your strongest model one good question in a fresh chat. It costs far less than a long session that explores.
- Let a small model or plain search find the area first, then pack it.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

It ranks by words and imports. Name the feature the way the code does and it works better.
