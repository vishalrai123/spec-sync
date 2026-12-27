---
name: check
description: Use when checking whether BRDs, use cases, and code still agree, finding what is out of date, seeing where specs and code live, tracing which code implements a requirement, or finding which requirement a file belongs to.
argument-hint: "[id or file]"
---

# check

`<plugin>` is the Ancilla plugin folder: `${CLAUDE_PLUGIN_ROOT}`. If that is not an absolute path (agents other than Claude Code leave it as written), use the folder two levels above this `SKILL.md`; in Antigravity that is normally `~/.gemini/config/plugins/ancilla`. `<root>` is the project whose specs these are. First read `<plugin>/references/format.md`: it defines the files, ids and rules used below.

- **Is anything out of step?** Run `node "<plugin>/scripts/spec.mjs" check --root "<root>"`. Exit 0 means all agree, 1 means broken links or drift, 2 means there are no specs yet. Each line names the skill to run next. This skill only reports: do not fix anything unless asked.
- **What lies where?** Read `docs/spec/MAP.md`. It goes from BRD to use case to code, and from code file back to use cases. Run `node "<plugin>/scripts/spec.mjs" map --root "<root>"` first if files were just added.

"Agree" means nothing changed since a person or skill last compared them. It does not prove the documents are right, so never report it as that. A change inside a method that a use case does not name is not noticed.
