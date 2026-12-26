---
name: json-mender
description: "Gets valid JSON out of a model's reply without another call: strips the chat around it, repairs quotes, commas, comments and cut-off ends, and checks it against a schema. Use whenever code reads JSON from a model, or a reply does not parse."
license: MIT
compatibility: Needs Node.js 18 or newer
---

# json-mender

`scripts/json-mender.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Pipe the reply in: `some-model "..." | node scripts/json-mender.mjs --schema order.schema.json`.
2. Exit code 0 means that the JSON on standard output is safe to use.
3. If it still fails, run it with `--retry` and send that short message back to the model.

## Reading the result

What was repaired is listed on standard error. Many repairs on every reply mean that the prompt needs work.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- Each repair that works saves a whole call.
- The retry message names only what is wrong, so the second answer is short to ask for.
- It lets a small model do jobs that needed a big one only for its tidy output.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

It never invents a missing value. The schema check covers the common part of JSON Schema.
