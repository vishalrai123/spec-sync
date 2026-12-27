# Changelog

## 1.0.0 (2026-12-27)

First public release.

- Five skills for Claude Code and Google Antigravity: `code-to-brd`, `brd-to-usecase`, `usecase-to-brd`, `code-to-usecase` and `check`.
- Dual-runtime plugin manifests (`.claude-plugin/` and `.antigravity-plugin/plugin.json`).
- One script, no dependencies: `check`, `map` and `sync`, with exit codes for CI.
- Tracks the exact method a use case names, in Java, JavaScript, TypeScript, React and Python.
- Reports a conflict when two sides changed, and the skills ask before editing either.
- Agreed rules that are not built yet carry a "(not built yet)" marker and get their own use case.
- Explains a merge conflict in its record file, and refuses options it does not know.
- Four test cases in `evals/`, a docs page in `docs/`, and CI on Linux and Windows.
