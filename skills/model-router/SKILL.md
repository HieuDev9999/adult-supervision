---
name: model-router
description: "Learns from logged results which model to use for which kind of work, weighing price against failures. Use when several models are available and the question is which one to send a task to, or when a cheap model failed and the next step up is needed."
license: MIT
compatibility: Needs Node.js 18 or newer
---

# model-router

`scripts/model-router.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Set it up once: `node scripts/model-router.mjs init --models "small:1,medium:3,large:5"`, with your own names and prices.
2. Before a task, run `node scripts/model-router.mjs pick --kind tests` and use the model that it prints.
3. After it, run `node scripts/model-router.mjs log --kind tests --model small --ok yes`. Say yes only when a check passed, such as the tests.
4. If it failed, ask who is next with `pick --kind tests --after small`.

## Reading the result

`report` shows the record for each kind of work. `simulate` shows how fast it learns, on made-up numbers.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- The cheap model gets the work it can do, and the strong one gets the rest.
- Let the strong model plan and review, and let the pick decide who types.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

It is as honest as what you log. It does not call any model by itself.
