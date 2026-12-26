---
name: phantom-deps
description: "Finds imports of packages that are not declared, and names that look invented or misspelled, in JavaScript, TypeScript and Python. Use after a model writes code with new imports, before installing anything it suggested."
license: MIT
compatibility: Needs Node.js 18 or newer
---

# phantom-deps

`scripts/phantom-deps.mjs` is one file with no packages to install. Paths below start in this skill's folder, so put its full path in front when you run it from a project. `--help` lists every option, and `--json` gives output for scripts.

## Steps

1. Run `node scripts/phantom-deps.mjs .` in the project. It works without a network.
2. If something undeclared shows up, run it again with `--online`. That sends only those names to npm and PyPI and says whether they exist and how old they are.
3. Do not install a name that does not exist, or one that is days old and looks like a famous package. Find the real one, or write the few lines yourself.

## Reading the result

A name that is one letter from a popular package is how people get malware.

Exit code 0 means nothing to do, 1 means there are findings, and 2 means the command was used wrongly.

## Saving tokens

- No model is needed for this check.
- Fix the import list first, then run the tests. It saves a round of "module not found" logs.
- Run the script. Do not read its source into the conversation, and do not redo its work by hand.

## Limits

Imports built from strings at run time are not seen.
