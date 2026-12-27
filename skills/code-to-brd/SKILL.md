---
name: code-to-brd
description: Use when writing or updating BRDs (business requirement documents) from existing code, documenting what an app or screen offers, reverse-engineering requirements, starting specs for an old codebase, or updating a BRD after code changed.
argument-hint: "[screen, folder or BRD id; default: whole app]"
---

# code-to-brd

`<plugin>` is the Ancilla plugin folder: `${CLAUDE_PLUGIN_ROOT}`. If that is not an absolute path (agents other than Claude Code leave it as written), use the folder two levels above this `SKILL.md`; in Antigravity that is normally `~/.gemini/config/plugins/ancilla`. `<root>` is the project whose specs these are. First read `<plugin>/references/format.md`: it defines the files, ids and rules used below.

1. **Find the screens.** List routes, pages, templates and jobs in scope. Merge pages that are one screen to a user, such as one login page per role. Show the list in your reply so the user can see what was merged. Check `docs/spec/brd/` first: update an existing BRD instead of writing a second one. If specs exist, run `node "<plugin>/scripts/spec.mjs" check --root "<root>"` and ask about anything marked CONFLICT, "use case changed" or "BRD changed" before editing it, because a person edited that document.
2. **Read before writing.** For each screen follow the path from the page to the handler, the service and the query. Rules hide in queries, form attributes, scheduled jobs and security settings, not only in handlers.
3. **Write the BRD.** Rules are what the code enforces now. Test each one: is it enforced on the server, or only in the page? Can a user reach another user's record? Can it run twice, or fail halfway? A "no" that matters is a known problem.
4. **Add its use cases.** A BRD reaches code only through its use cases, so write one short use case per action, with `code` links.
5. **Record it.** Run `node "<plugin>/scripts/spec.mjs" sync <UC ids> --root "<root>"` with the use cases you wrote or compared. If it refuses, fix the links it names. Then run `check` and look at the code no use case mentions: each file is either a screen you missed or something to leave out on purpose. Say which.

For a large app, split the screens by area and give each part to a subagent with this file and the format file. Hand out BRD numbers first, so no two parts use the same one, and tell them not to run `sync`: run it yourself once they are done, because it rewrites one shared file.

Report: BRDs written or changed, the most serious known problems, and questions only the user can answer.
