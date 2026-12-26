# json-mender

**Stop paying for a second call because of one trailing comma.**

Gets valid JSON out of a model's reply without another call: strips the chat around it, repairs quotes, commas, comments and cut-off ends, and checks it against a schema.

```console
$ json-mender reply.txt --schema order.schema.json
{
  "item": "Desk lamp",
  "qty": 2,
  "note": "He said \"no rush\" twice",
  "size": "Large"
}
json-mender: took it out of a code block; quoted the keys; changed the quotes to double quotes; removed comments; escaped quotes inside a string; removed extra commas; $: renamed "Size" to "size"; $.qty: turned string into integer; $.size: "large" became "Large"
```

```console
$ json-mender broken.txt --schema order.schema.json --retry
Your last reply was close. Change only this and send the whole JSON again, with nothing around it:
- $.qty is string, but must be integer
- $.size is "huge", but must be one of "Small", "Large"
```

That is real output. The files are in [`examples/json-mender`](../../examples/json-mender).

## Try it

```sh
npx github:HieuDev9999/adult-supervision json-mender --help
```

Or copy `scripts/json-mender.mjs` anywhere. It is one file and needs nothing but Node.js 18.

## Give it to your agent

```sh
npx skills add HieuDev9999/adult-supervision --skill json-mender
```

This works for Claude Code, Codex, Gemini CLI, Antigravity, Cursor and others. The agent reads [SKILL.md](SKILL.md) when it needs it.

## What it cannot do

It never invents a missing value. The schema check covers the common part of JSON Schema.

Part of [adult-supervision](../../README.md). MIT license.
