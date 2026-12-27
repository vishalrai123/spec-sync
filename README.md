<div align="center">

<img src="docs/assets/icon.png" width="112" alt="Ancilla">

# Ancilla

**Know when your requirements and your code stop agreeing.**

[![CI](https://github.com/vishalrai123/ancilla/actions/workflows/ci.yml/badge.svg)](https://github.com/vishalrai123/ancilla/actions/workflows/ci.yml)
![version 1.0.0](https://img.shields.io/badge/version-1.0.0-2b3191)
![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-d97757)
![Google Antigravity plugin](https://img.shields.io/badge/Antigravity-plugin-00c2ff)
![no dependencies](https://img.shields.io/badge/dependencies-none-2b3191)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

[Why](#why-use-it) · [Install](#install) · [Quick start](#quick-start) · [How it works](#how-it-works) · [CI](#run-it-in-ci) · [Limits](#limits)

</div>

Ancilla is a plugin for **Claude Code** and **Google Antigravity** that keeps three things in step: business requirements (BRDs), use cases and code. It writes any one of them from another, links each use case to the exact methods behind it, and tells you which side changed.

It has already been used on real project work.

<p align="center">
  <img src="docs/assets/ancilla-overview.jpg" width="900" alt="Ancilla: 3-way BRD, use case, and code traceability and drift triage diagram.">
</p>

## Why use it

| When this happens | Without Ancilla | With Ancilla |
|---|---|---|
| Code changes | Someone has to remember which document it affects | The affected use case is named, with the command to run |
| A document and the code both change | The last person to write wins | It reports a conflict and a person decides |
| The code breaks a written rule | The document gets "updated" to match the bug | The rule stays, and the breach is listed as a known problem |
| A rule is agreed but not built | It reads as if it already works | It is marked "not built yet" and has its own use case to build from |
| "Where is this rule enforced?" | Search the codebase | Open the map: requirement, use case, method |
| An old app has no requirements | Weeks of reading, or none are written | Drafted from the code, screen by screen, with sources |

### The same request, tried both ways

Each case gives an agent one request on a small sample shop, with and without the plugin. Each side ran once per version of the plugin, and the plugin was improved between runs. Treat them as examples and not as a benchmark. The cases are in [`evals/`](evals).

| Situation | Claude alone | Claude with Ancilla |
|---|---|---|
| The document and the code were both edited | Rewrote the business rule without asking | Changed nothing, showed all three values and asked |
| The code dropped a check the rules require | Mentioned it in chat only | Recorded it in the BRD as a known problem |
| A new rule was added that the code lacks | Rewrote the existing flow as if the rule was built, and said in chat that it is not | Left the existing flow alone and wrote new use cases marked as not built |
| A new flow was agreed first | Added the rules with nothing to show that one is not built | Added the rules and marked the one that is not built |

## Install

You need Node 20 or later and nothing else.

### Claude Code

In Claude Code:

```text
/plugin marketplace add vishalrai123/ancilla
/plugin install ancilla@ancilla
```

| Task | Command |
|---|---|
| Update | `claude plugin marketplace update ancilla`, then `claude plugin update ancilla@ancilla` |
| Turn off | `claude plugin disable ancilla@ancilla` |
| Remove | `claude plugin uninstall ancilla@ancilla` |

### Google Antigravity

The same repository is a native Antigravity plugin (`.antigravity-plugin/plugin.json` plus the same `skills/`, `references/`, and `scripts/`). With the Antigravity CLI:

```text
agy plugin install https://github.com/vishalrai123/ancilla
```

If your `agy` version installs only from a local folder, clone the repo first and run `agy plugin install ./ancilla`. Without the CLI, clone it directly into Antigravity's global plugin folder:

```text
git clone https://github.com/vishalrai123/ancilla ~/.gemini/config/plugins/ancilla
```

On Windows PowerShell:

```powershell
git clone https://github.com/vishalrai123/ancilla "$env:USERPROFILE\.gemini\config\plugins\ancilla"
```

To remove it, run `agy plugin uninstall ancilla`, or delete `~/.gemini/config/plugins/ancilla`.

## Quick start

**You have code and no requirements.** Start with one screen, so you can judge the result before doing the whole app:

```text
/ancilla:code-to-brd the orders screen
```

**You have requirements and no code.** Write a BRD in the [spec format](references/format.md), then:

```text
/ancilla:brd-to-usecase BRD-04
```

The use cases marked `code: []` are your build list.

**Something changed.** Ask what is out of step:

```text
/ancilla:check
```

In Antigravity, ask for the skill by name or in plain words (for example, "use the `check` skill" or "document what this app does").

### Commands

| Command | Use it when |
|---|---|
| `/ancilla:code-to-brd` | You have an app and no requirements, or the code moved on |
| `/ancilla:brd-to-usecase BRD-04` | A requirement is new or changed |
| `/ancilla:usecase-to-brd UC-04.3` | A flow was agreed or edited first |
| `/ancilla:code-to-usecase UC-04.3` | Code changed and the flow should follow |
| `/ancilla:check` | You want to know what is out of date, or where something lives |

You can also ask in plain words, such as "document what this app does" or "which requirement does this file belong to?"

## How it works

### What lies where

| Layer | Answers | Place in your project |
|---|---|---|
| BRD | What does this screen offer, and what rules must hold? | `docs/spec/brd/` |
| Use case | What does a person do, step by step? | `docs/spec/usecases/` |
| Code | How is it done? | where it already is; each use case names its methods and files |
| Map | Which belongs to which, in both directions | `docs/spec/MAP.md` (generated) |

A BRD reaches code through its use cases: `BRD-04` → `UC-04.3` → `OrderController.java#refund`. Everything is plain Markdown in your own repository, so it shows up in diffs and reviews.

### How it knows what changed

After comparing, a skill records a short fingerprint of the BRD, the use case and the exact methods the use case names. Later, `check` compares them again:

| What moved | What it says |
|---|---|
| Nothing | `BRDs, use cases and code agree.` |
| The BRD | `BRD-01 changed: run brd-to-usecase BRD-01` |
| The use case | `use case changed: run usecase-to-brd UC-01.1, and check the code still does this` |
| The code | `code changed: run code-to-usecase UC-01.1` |
| Two or more | `CONFLICT, BRD and code both changed: ask which one is right` |

The check is an ordinary script. It calls no model, uses no tokens and contacts nothing.

### Facts come from code, intent comes from people

Code can show what happens. It cannot show what was wanted. So the skills never invent a reason, never drop a rule because the code breaks it, and never overwrite a document someone edited until you say which side is right.

## Run it in CI

The exit code is `0` when everything agrees, `1` when something is out of step and `2` when there are no specs.

```yaml
- uses: actions/checkout@v4
- uses: actions/checkout@v4
  with: { repository: vishalrai123/ancilla, path: .ancilla }
- uses: actions/setup-node@v4
  with: { node-version: 22 }
- run: node .ancilla/scripts/spec.mjs check
```

## Limits

- "Agree" means nothing changed since the last comparison. It does not prove a document is right.
- A method is tracked by its own text. A change inside something it calls is noticed only if the use case names that too.
- Methods are found by a small scanner, not a full parser. It is tested on Java, JavaScript, TypeScript, React and Python. When it cannot find a declaration it tracks the whole file, which reports more changes than needed rather than fewer.
- Editing a comment or re-wrapping a line inside a method counts as a change.
- It never edits your code.

## Development

```bash
npm test                  # checker, scanner, manifests, and skill checks
claude plugin validate .
```

| Path | Contents |
|---|---|
| `skills/` | The five skills |
| `.claude-plugin/`, `.antigravity-plugin/` | Claude Code and Google Antigravity manifests |
| `references/format.md` | The document format and the rules every skill follows |
| `scripts/` | `spec.mjs` (check, map, sync) and `declarations.mjs` (finds methods) |
| `evals/` | Test cases for the skills |
| `docs/` | The docs page, with a live version of the three-sheet comparison |

## License

MIT. See [LICENSE](LICENSE).
