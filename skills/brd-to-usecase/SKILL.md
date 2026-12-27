---
name: brd-to-usecase
description: Use when turning a BRD into step-by-step use cases, updating use cases after a BRD changed, or when the user asks for user flows, acceptance steps, or scenarios from requirements, even if they do not say "use case".
argument-hint: "<BRD id>"
---

# brd-to-usecase

`<plugin>` is the Ancilla plugin folder: `${CLAUDE_PLUGIN_ROOT}`. If that is not an absolute path (agents other than Claude Code leave it as written), use the folder two levels above this `SKILL.md`; in Antigravity that is normally `~/.gemini/config/plugins/ancilla`. `<root>` is the project whose specs these are. First read `<plugin>/references/format.md`: it defines the files, ids and rules used below.

1. **See what exists.** Run `node "<plugin>/scripts/spec.mjs" check --root "<root>"`. For any use case marked CONFLICT, ask the user which side is right before editing it. Read the BRD, its current use cases (`brd: <id>`) and, if they link to code, that code.
2. **Find the gaps.** Every rule should be used by at least one use case. Every action in the offering needs one. A rule marked "(not built yet)", or one you find the code does not do, needs a use case with `code: []`. If the BRD does not mark such a rule, add the marker. An idea under Planned business changes becomes a use case only when the user asks to plan it.
3. **Write or edit.** One use case per goal. Fill in Other paths by asking, for each step: what if the person is not allowed, the record has already changed, the input is wrong, it is sent twice, or an outside service is down? If the BRD does not say what should happen, add an open question to the BRD instead of guessing.
4. **Keep built and planned apart.** Do not change the steps of a built use case to describe something the code does not do. Give new behaviour its own use case with `code: []`, and if it will replace a built one, name that one under Before.
5. **Record it.** Run `node "<plugin>/scripts/spec.mjs" sync <UC ids> --root "<root>"` with the use cases you compared, leaving out any conflict still waiting for an answer.

Report: use cases added or changed, those with no code yet (this is the build list), and open questions.
