# Spec format

Three layers, three places. Each fact is written once, in the layer that owns it.

| Layer | Answers | Lives in | Owns |
|---|---|---|---|
| BRD | What does this screen offer the business, and what rules must hold? | `docs/spec/brd/BRD-01-short-name.md` | Offering, rules, known problems, plans |
| Use case | What does a person do, step by step? | `docs/spec/usecases/UC-01.1-short-name.md` | Steps, other paths, result, links to code |
| Code | How is it done? | wherever the project keeps it | Behaviour |

`docs/spec/MAP.md` (generated) lists every link in both directions. `docs/spec/.sync.json` (generated) records what each layer looked like when they last agreed. Commit both, and never edit either by hand.

One BRD covers one screen, or one job when there is no screen (an import, a scheduled task). One use case covers one thing a person or system sets out to do. When the same action can start from two screens, write it once and refer to it by id from the other. For work nobody triggers by hand, the actor is `System` and the first `code` link is whatever starts it. The use case number starts with its BRD number: UC-04.3 belongs to BRD-04. Never reuse or renumber an id, because commits and tests refer to it. A new one takes the number after the highest ever used, even if that one was removed.

## BRD

```markdown
---
id: BRD-04
title: Orders and refunds
area: Shop
---
## Offering
One or two sentences: who uses this screen and what it is worth to them.

## Rules
- BR-04.1 Only the customer who placed an order can refund it.
- BR-04.2 A refund over 500 needs a manager's approval. (not built yet)

## Known problems
- What the code does wrong or leaves out today, compared with the offering or a rule.

## Planned business changes
- Ideas nobody has agreed yet.

## Planned code changes
- Technical work that does not change a rule.

## Open questions
- Only a person can answer these.
```

Leave out a section that would be empty. Do not list the use cases in the BRD: the map does that, and a second list goes stale.

## Use case

```markdown
---
id: UC-04.3
title: Refund an order
brd: BRD-04
actor: Customer
code:
  - src/main/java/shop/OrderController.java#refund
  - src/main/resources/templates/orders.html
---
## Before
What must be true at the start.

## Steps
1. The customer opens an order and asks for a refund.
2. The system marks the order Refunded.

## Other paths
- The order was already refunded: the system refuses.

## Result
What is different afterwards, including messages sent.

## Rules
BR-04.1
```

- `code` lists the entry point first, then the other places that decide this behaviour (a query, a template, a job). Use `path#name` for a method, function or class, and a bare path for a template or config file. For a method inherited from a framework, link your own method that calls it. When the use case is not built yet, write `code: []`.
- Paths start at the project root and use `/`.
- Steps describe what the system does **today**. If that is wrong, still describe it, and record the fault under Known problems in the BRD.

## Rules for every direction

- **Facts come from the source layer; intent comes from people.** Code can show what happens. It cannot show what was wanted, so never invent a reason, and never delete or reword Offering, Planned changes or Open questions because the code differs. One exception: when the code now does a planned change, move that line to Rules with the next free number and say so.
- **Agreed is not the same as built.** A rule people have agreed goes under Rules with a number, so use cases can name it. While the code does not do it, end it with "(not built yet)". If it replaces a rule that is still in the code, add "Replaces BR-04.1 when built." and leave the old rule alone. Its steps go in a use case with `code: []`, and that use case names the one it replaces under Before. Once the code does it, drop the marker, link the code, and remove what it replaced.
- **A mismatch is not automatically an update.** If the code breaks a written rule, keep the rule and add a known problem. Change the rule only when the user says the rule is wrong.
- **Someone edited the document? Ask first.** `check` says CONFLICT when more than one side changed, and "use case changed" or "BRD-04 changed" when only a document did. In all three cases a person may have made a decision there. Do not overwrite it from code until the user has said which side is right. This is about what `check` says before you start: once you edit, it reports your own edits the same way until you sync.
- **Change only what moved.** Edit the affected lines and leave the rest as it was, so the diff is reviewable.
- **Say how a rule is enforced.** A rule holds on the server unless it says otherwise. End it with "(browser only)" or "(not enforced)" when that is the case, and add a known problem. Write an unenforced rule only when the screen plainly intends it, such as an admin page being for admins.
- **Read the code you cite.** Every rule and step taken from code must come from lines you opened, including the queries and settings they rely on.
- **Never edit code.** These skills write documents only.
- **Do not copy secrets** such as passwords, keys or tokens from code into a spec. Say that one is there and where.
- **Sync only what you compared.** `sync` records that a use case, its BRD and its code were checked against each other. Pass the use case ids you checked, never a wider set. Changing a BRD's offering, rules or plans marks its other use cases "BRD changed": look at each, then sync those the change does not affect. Known problems and open questions do not count as a change.
- **Plain words.** A business reader should follow a BRD without knowing the code.
