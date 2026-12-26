---
name: shot-lint
description: "Keeps people, places and light the same across a list of AI video or image prompts, by locking the wording in a \"bible\" and checking each shot against it. Use before generating clips with Veo, Sora, Kling, Runway or an image model."
license: MIT
compatibility: Needs Node.js 18 or newer
---

# shot-lint

`scripts/shot-lint.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Get a sample with `node scripts/shot-lint.mjs --example`. Put each character, place and look in "bible".
2. Name them in shots as {mai} or {kitchen}, never in free words.
3. Run `node scripts/shot-lint.mjs shots.json`, fix the errors, then print the finished prompts with `--compile`.

## Reading the result

"drift" means that a character was described by hand. That is how faces and clothes change between clips.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- A clip that has to be made again costs more than any prompt. Lint first.
- Let a strong model write the bible once. A small one can write the shots.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

The same words do not promise the same face. Use reference pictures too where your video model takes them.
