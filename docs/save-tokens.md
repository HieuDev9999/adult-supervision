# How to spend fewer tokens on the expensive models

A strong model is worth its price when it thinks. It is not worth it when it reads logs, counts brackets or looks for a file. This page is about telling the two apart.

## Why sessions get expensive

An agent sends the conversation again with every step. A 4,000 token test log printed at step 5 of a 60 step session is read again 55 times. Caching makes those reads cheaper. It does not make them free, and it does not give back the room they take.

So there are three things to look after, in this order:

1. **What stays in the conversation.** Big outputs, whole files, screenshots.
2. **What is there before you start.** Rules files, skill descriptions, tool lists.
3. **Which model does the work.**

## 1. Keep big things out

| Instead of | Do this |
| --- | --- |
| `npm test` | `log-distill -- npm test` |
| Reading a whole file to find one function | `rg -n "functionName"`, then read those lines |
| Pasting a repository into a chat | `context-pack "your question" .` |
| Sending two screenshots to ask what moved | `pixel-diff before.png after.png` |
| A screenshot to look for sideways scroll | `overflow-hunt src/` |
| Pasting a large JSON file | `jq` for the part you need |
| Asking for a file to be written again | Ask for a diff, then `patch-surgeon` |
| A second call because the JSON was broken | `json-mender --schema` |

Good companions that are not part of this project: [ripgrep](https://github.com/BurntSushi/ripgrep) for search, [jq](https://jqlang.org) for JSON, [ast-grep](https://ast-grep.github.io) for changing the same pattern in many files, and `git diff --stat` before a full diff.

## 2. Start lighter

- `context-diet .` shows what each tool reads before your first word.
- `prompt-lint CLAUDE.md` finds the rules that repeat or contradict each other.
- `mcp-lint --run "..."` shows what a tool server adds to every message. Turn off the ones that you do not use today.
- Put knowledge that is needed once a week into a skill. A skill costs one line until it is used. A rules file costs all of its lines on every turn.

## 3. Give each model the work that fits it

A split that works well:

| Step | Who |
| --- | --- |
| Look around, find files, gather facts | Small model, or `context-pack` |
| Decide what to do and write the plan | Strong model, in a fresh chat with only the facts |
| Type it out | Middle or small model, following the plan |
| Check it | Scripts first: tests, `test-guard`, `phantom-deps`, `overflow-hunt` |
| Review what is risky | Strong model, on the output of `diff-risk --brief` |

Do not guess which model is good enough. Write a few cases for `prompt-regress` and try the small one, or let `model-router` keep the score as you work.

When the small model fails twice, do not let it try a third time in the same chat. Write down what was tried with `attempt-ledger`, and hand that short brief to the stronger model in a new chat. It should not have to pay for reading the failed attempts.

## 4. Look back once a week

`session-autopsy --last 10` shows where the tokens went. Then `session-autopsy --rules` prints the lines for your rules file that would have prevented it.

## What the numbers here mean

All token counts in these tools are estimates, because each model counts in its own way. They are good for comparing two things. They are not a bill.
