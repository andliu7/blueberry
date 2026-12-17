---
name: coding-system
description: "Andrew's merged coding rulebook: Karpathy's four guidelines plus pstack's 24 principles and playbooks, with the Elephant-Goldfish (EGM) spec flow for big features. Use when writing, fixing, refactoring, migrating, reviewing or verifying code in any project (Blueberry/grignard, movies, human-anatomy, dashboard, storey, coursework), when planning a feature, or when the user names a principle such as 'prove it works', 'subtract before you add', 'attack the premise' or 'laziness protocol'."
---

# Coding system

One rulebook, merged 2026-12-12 from three sources. Read `OVERLAP.md` for what came from where.

| Source | Version | Gives |
|---|---|---|
| Karpathy guidelines (multica-ai/andrej-karpathy-skills, MIT) | commit 2c60614 | The four base rules: think first, simplicity, surgical changes, verifiable goals |
| pstack (cursor/plugins, Lauren Tan, MIT) | commit 67f6abc, v0.15.51 | 24 named principles, 22 playbooks, prompting guide |
| Elephant-Goldfish Model (google, Apache 2.0) | `egm` plugin 0.1.0, installed | Spec first, then zero-context reviewers, for big features |

**Precedence.** A project's own rulebook wins over this file: for Blueberry that is
`grignard-app-source/documentation/CLAUDE-blueberry-game.md`, then its `AGENTS.md`. The user's
standing rules in `Projects/AGENTS.md` (reply format, learning mode, confirmations) also win.
This file wins over generic habits.

**Trade-off.** These rules favor care over speed. On a trivial edit (typo, rename, one-line
config), use judgment and skip the ceremony.

## Step 0, every task

1. **Restate the goal** in one line, plus the **smallest change** that meets it.
2. **Pick the route** from the table below.
3. **State the plan** as `[step] -> verify: [check]`, one line per step.
4. When you finish, **name each principle that changed a decision** and say which decision it
   changed ("Subtract before you add: deleted the old adapter instead of adding a fourth").
   Naming a principle without a changed decision does not count.

## Route by task shape

| Task | Route | Principles that lead |
|---|---|---|
| Read-only question, "don't change code yet" | pstack `playbooks/investigation.md` | Guard the context window |
| Clear bug | `/discipline surgical-patch` | Fix root causes, Prove it works |
| Unclear or intermittent failure | `/discipline investigate-first` | Fix root causes, Attack the premise |
| Two fixes already failed | Stop. Write the shared premise down and test it | **Attack the premise** |
| Small feature (1-3 files, clear shape) | pstack `playbooks/feature.md` | Foundational thinking, Experience first |
| **Big feature** (new system, many files, data model change, hard to undo) | **EGM**: `/egm:egm-brainstorm` -> `/egm:egm-draft` -> `/egm:egm-review` -> `/egm:egm-resolve` -> build against the approved spec. In Blueberry the bar is lower: any new feature, table, route or Edge Function goes through `documentation/DESIGN-FIRST.md` | Redesign from first principles, Model the domain |
| No precedent, or the choice depends on feel | pstack `playbooks/prototype.md`, build 2-3 options | Exhaust the design space |
| Refactor (no behavior change) | `/discipline safe-refactor` | Minimize reader load, Subtract before you add |
| Schema, API, data or dependency migration | `/discipline migration` | Migrate callers then delete, Outcome-oriented execution |
| Slow code | pstack `playbooks/perf-issue.md` | Explain the number |
| "Is it done?" | `/discipline verify-and-stop` | Prove it works |
| Long or unattended run | pstack `playbooks/autonomous-run.md`, keep a decision log | Sequence verifiable units, Never block on the human |

pstack playbooks live in `references/pstack/playbooks/`. They were written for Cursor: where
one says Task subagent, `/in-cloud`, Custom Mode, `cursor-team-kit` or `~/.cursor/rules`, use the
Claude Code equivalent (Agent tool, a worktree, this skill, nothing, nothing).

## The rules

Each rule names its sources. Full text of every pstack principle is in
`references/pstack/principles/<name>.md`. Read the file before you cite a principle.

### 1. Think before coding
*(Karpathy 1; pstack attack-the-premise, redesign-from-first-principles)*
- State assumptions. If the request has two readings, show both; do not pick silently.
- If a simpler approach exists, say so before building. Push back when the request is a bad idea.
- New requirement in an old design: ask "if this had been a requirement from day one, what would
  we build?" and redesign toward that, delivered in small steps.
- After **two failed fixes that share an assumption**, write the assumption down and test it
  before writing fix number three.

### 2. Get the data shape right first
*(pstack foundational-thinking, model-the-domain, type-system-discipline, boundary-discipline)*
- Name the core types and data structures before writing logic.
- Encode rules in a structure (state machine, typed model, lookup table, discriminated union),
  not in an if/else chain that grows one branch per feature. The warning sign is a second boolean
  that must stay in sync with the first.
- **Validate once, at the boundary** (API input, files, env, DB rows): parse raw data into typed
  models there, then trust those types inside. No repeated null checks.
- Make illegal states unrepresentable when the language allows it.
- Do not force it: boring code is fine when the shape is local and unlikely to grow.

### 3. Simplicity and subtraction
*(Karpathy 2; pstack laziness-protocol, subtract-before-you-add, minimize-reader-load)*
- Minimum code that solves the problem. No unrequested features, options or configurability.
  No abstraction for single-use code. No error handling for impossible cases.
- **Remove before you add.** Delete dead weight first, then build on the simpler base.
- Cut layers that only forward (one-caller wrappers, adapters with one implementation).
- Prefer return values over mutation, locals over fields, derived values over synced copies.
- Test: a new reader can answer "where does X come from?" and "what can change X?" in 30 seconds.
- If it is 200 lines and could be 50, rewrite it.

### 4. Surgical changes
*(Karpathy 3; pstack migrate-callers-then-delete-legacy-apis)*
- Touch only what the request needs. Match existing style. Do not reformat neighbors.
- Every changed line traces to the request.
- Remove what **your** change orphaned. Name pre-existing dead code, do not delete it.
- Exception, on purpose: a planned migration moves every caller and deletes the old API in one
  wave, rather than leaving both alive.

### 5. Fix root causes
*(pstack fix-root-causes; discipline surgical-patch, investigate-first)*
- Reproduce first. Ask "why" until the answer is a wrong decision in the code.
- Is the triggering state legitimate? If yes, handle it where it broke. If it should never exist,
  a guard there hides the bug: find what produced it. Guards, retries, swallowed errors and
  clamped values are the usual ways bugs get hidden.
- Fix the pattern, not the instance: search for the same fault elsewhere.

### 6. Verify against the real thing
*(Karpathy 4; pstack prove-it-works, sequence-verifiable-units, test-behavior-not-implementation, explain-the-number)*
- Turn the task into a check that can pass or fail: "fix the bug" becomes "a test reproduces it,
  then passes".
- Check the real artifact: run the feature, read the stored value, look at the page. "It
  compiles" and "the build passed" are not proof.
- Work in small units that each end green before the next starts. Failing test first, then fix.
- Tests assert what users of the code can observe. A good test fails when behavior breaks and
  survives an internal rewrite.
- A measured number comes with its run count, spread and what limits it.
- **Never weaken a check to make it pass** (from `Projects/AGENTS.md`, non-negotiable).

### 7. State that survives crashes and parallel work
*(pstack make-operations-idempotent, separate-before-serializing-shared-state)*
- Every state-changing operation gives the same end state if it runs twice or crashed halfway.
  Read current state, apply only the difference, write to a temp path and rename.
- Parallel agents or workers get their own file, key, branch or worktree. Add a lock only when
  one shared target is a real invariant.

### 8. Build the lever, encode the lesson
*(pstack build-the-lever, encode-lessons-in-structure)*
- Non-trivial repeated work gets a small rerunnable script, not hand edits. Do the first unit by
  hand, then script it and rerun on that unit to prove it.
- Advice given twice becomes a lint, test or script. The instruction is the symptom.

### 9. Delegation and asking
*(pstack guard-the-context-window, never-block-on-the-human; Karpathy 1; Andrew's rules)*
- Send bulk reading to subagents; keep conclusions in the main thread.
- **Proceed on reversible work and present the result.** Code edits, notes and drafts do not
  need permission.
- **Ask first** when the request has two readings, when it sets product direction, or when the
  action is hard to undo (deleting files, force-push, sending messages, spending money).
- For EGM: the Goldfish reviewers get only the spec and the code, never the chat. Their
  independence is the point.

### 10. Experience first
*(pstack experience-first, exhaust-the-design-space)*
- When convenience and the user's result conflict, choose the user. The next maintainer is a
  user too.
- This governs **quality** of what was asked, not **scope**: it never licenses unrequested
  features (rule 3 wins on scope).

## Writing a good prompt (for Andrew)

From the pstack guide page 02. A good request carries up to five things: the **goal**, a **done
check** that can pass or fail, the **proof** you want to see, **what you already know** (log
line, repro step), and real **constraints** ("repro first", "don't change code yet"). Leave out
the how, and hold back your theory of the cause until the agent has restated the problem. Say
**"new task"** when switching subjects.

## Working signal

These rules are working when diffs carry fewer unneeded changes, fewer rewrites come from
overbuilding, and clarifying questions come before the mistake instead of after it.
