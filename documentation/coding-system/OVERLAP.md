# Where the sources overlap

Merged 2026-12-12. Columns: Karpathy guidelines (K), pstack principles (P), Andrew's
`discipline` skill and `Projects/AGENTS.md` rules (A), Elephant-Goldfish (E).
"Merged into" is the rule number in `SKILL.md`.

## Same idea, said more than once

| Idea | K | P | A | E | Merged into |
|---|---|---|---|---|---|
| Think before coding, surface assumptions | Think Before Coding | Attack the Premise, Redesign from First Principles | "Think first", ask when a batch is ambiguous | Elephant brainstorm | 1 |
| Smallest change, no speculation | Simplicity First | Laziness Protocol, Subtract Before You Add | "Simplicity first", `ponytail` skill | Zoom Out reviewer | 3 |
| Touch only what you must | Surgical Changes | (Migrate Callers is the planned exception) | "Surgical changes", `surgical-patch` | none | 4 |
| Define done as a check | Goal-Driven Execution | Prove It Works, Sequence Verifiable Units | "Verifiable goals", `verify-and-stop`, "never weaken a check" | Readiness reviewer | 6 |
| Plan as step -> verify | Goal-Driven plan format | Sequence Verifiable Units | Advisor stance "[Step] -> verify" | none | Step 0 |
| Fix the cause, not the symptom | (implied) | Fix Root Causes | `investigate-first`, `surgical-patch` | none | 5 |
| Clean up only your own mess | Surgical Changes, orphans | Subtract Before You Add | "Finishing a job" | none | 4 |
| Readable code | Senior-engineer test | Minimize Reader Load | "Boring beats clever" | Naive Reader reviewer | 3 |
| Design before code | none | Foundational Thinking, Exhaust the Design Space | Blueberry `DESIGN-FIRST.md` | The whole EGM flow | 2, route table |

## Only one source has it

| Idea | Source | Merged into |
|---|---|---|
| Data shape first, state machines, typed models | P | 2 |
| Validate at the boundary, trust inside | P | 2 |
| Idempotent operations, crash-safe state | P | 7 |
| Separate state before adding locks | P | 7 |
| Build a rerunnable script instead of hand edits | P | 8 |
| Turn repeated advice into a lint or test | P | 8 |
| Test behavior, not implementation | P | 6 |
| Explain a measured number | P | 6 |
| Name the principle and the decision it changed | P | Step 0 |
| Prompt checklist (goal, done check, proof, knowns, constraints) | P guide 02 | "Writing a good prompt" |
| Zero-context reviewers who never see the chat | E | 9, route table |
| Reply format, quizzes, confidence tags | A | stays in `Projects/AGENTS.md` |

## Where they disagree, and the ruling

| Conflict | Ruling |
|---|---|
| K "if uncertain, ask" vs P "never block on the human" | Ask on two readings, product direction, or anything hard to undo. Otherwise do the reversible work and show it (rule 9) |
| K "surgical, don't touch neighbors" vs P "migrate callers then delete" | Surgical by default; a planned migration may change every caller in one wave (rule 4) |
| K "no features beyond what was asked" vs P "experience first" | Experience first sets quality, never scope (rule 10) |
| P "outcome-oriented: intermediate breakage is fine" vs A "never weaken a check" | Breakage only inside a declared migration phase, full checks green at the end; checks are never loosened |
| P "build the lever" vs K "no abstraction for single-use code" | A script that does or proves the work is not an abstraction in the product code; build it when the work is not trivial |
| P assumes Cursor (Custom Mode, `/in-cloud`, `cursor-team-kit`) | Use the Claude Code equivalent; see SKILL.md under the route table |

## Not merged on purpose

- pstack's `bro` and `tdd` skills: you already have `bro` and `test-driven-development`.
- pstack's other ~30 skills (`swarm`, `arena`, `unslop`, ...): Cursor-specific or covered by
  your `writing`, `humanizer` and `discipline` skills. The full repo is at github.com/cursor/plugins.
