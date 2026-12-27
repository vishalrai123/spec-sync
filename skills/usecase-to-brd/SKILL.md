---
name: usecase-to-brd
description: Use when updating or creating a BRD from use cases, after a use case was edited, added, or removed, or when the user has flows, user stories, or scenarios and wants business requirements written up.
argument-hint: "<UC or BRD ids>"
---

# usecase-to-brd

`<plugin>` is the Ancilla plugin folder: `${CLAUDE_PLUGIN_ROOT}`. If that is not an absolute path (agents other than Claude Code leave it as written), use the folder two levels above this `SKILL.md`; in Antigravity that is normally `~/.gemini/config/plugins/ancilla`. `<root>` is the project whose specs these are. First read `<plugin>/references/format.md`: it defines the files, ids and rules used below.

1. **Read** the output of `node "<plugin>/scripts/spec.mjs" check --root "<root>"`. If it marks one of these CONFLICT, ask the user which side is right before editing. Then read the use cases, their BRD, and what changed (`git diff` or `git log -p` on the file helps).
2. **Lift, do not copy.** A BRD holds the rule behind the steps, not the steps. "The system refuses if the order was refunded" becomes "An order can be refunded only once". If a change affects only the wording or order of steps, the BRD needs no edit. Say so, then do steps 3, 6 and 7 only.
3. **Check what is built.** If the use case links to code, read that code. Sort what the use case says into what the code already does and what it does not do yet.
4. **Edit the BRD.** Go through every step and every other path, and make sure a rule stands behind each one that limits or requires something. Use the next free BR number. Mark a rule the code does not follow yet "(not built yet)". If a new flow contradicts a written rule, stop and ask which is right. With no BRD yet, create one, and ask for the offering if the use cases do not show it.
5. **Link back.** Put the rule ids in each use case's Rules section, and drop ids that no longer apply.
6. **Keep built and planned apart.** A use case with code links describes what the code does today. Move a flow the code does not do yet to its own use case with `code: []`, written out in full, put back today's steps in the built one, and tell the user you did. Do not change code.
7. **Record it.** Run `node "<plugin>/scripts/spec.mjs" sync <UC ids> --root "<root>"`.

Report: rules added, changed or contradicted, and code that now falls short.
