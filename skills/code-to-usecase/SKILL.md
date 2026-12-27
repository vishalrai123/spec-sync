---
name: code-to-usecase
description: Use when writing or updating step-by-step use cases from existing code, after code changed and documented flows may be out of date, or when the user asks how a feature works as a flow or wants scenarios or test cases derived from code.
argument-hint: "[UC id, file or feature]"
---

# code-to-usecase

`<plugin>` is the Ancilla plugin folder: `${CLAUDE_PLUGIN_ROOT}`. If that is not an absolute path (agents other than Claude Code leave it as written), use the folder two levels above this `SKILL.md`; in Antigravity that is normally `~/.gemini/config/plugins/ancilla`. `<root>` is the project whose specs these are. First read `<plugin>/references/format.md`: it defines the files, ids and rules used below.

1. **Pick the use cases.** Run `node "<plugin>/scripts/spec.mjs" check --root "<root>"`. Take those you were given, or those marked "code changed". To go from a file to its use cases, look in `docs/spec/MAP.md` under "From code to use case".

   For any marked CONFLICT, "use case changed" or "BRD changed", do not edit its use case or BRD yet, not even to add a note. Someone changed a document on purpose after the last sync, and overwriting or syncing it loses that decision. Show the user what each side says now, ask which is right, and carry on with the others.
2. **Read the code as it is now**, following every link in `code` and whatever it calls that decides the outcome. For a known change, read the diff too.
3. **Update the steps** to what the code does, with its failure paths. Fix `code` links that moved. A new entry point with no use case gets the next free number under the right BRD; if there is no BRD for it, use code-to-brd.
4. **Compare with the BRD's rules.** If the code now breaks a rule, keep the rule, end it with "(not enforced)", add a known problem to the BRD, and tell the user. If it fixes a known problem, finishes a planned change or builds a rule marked "(not built yet)", update the Rules to say what the code now enforces and drop the marker. Then link the code to the use case that planned it.
5. **Record it.** Run `node "<plugin>/scripts/spec.mjs" sync <UC ids> --root "<root>"`. Leave out any conflict still waiting for an answer.

Report: flows that changed, rules the code now breaks, and conflicts waiting for an answer.
