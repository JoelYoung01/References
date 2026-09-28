# Triage heuristics

The coordinating agent alone decides what to fix. Subagent output is input, not a todo list.

Every finding must land in exactly one report bucket: **Fixed**, **Non-issues**, **Optional (deferred)**, or **Needs sign-off**.

## Priority signals

1. **Frequency** — the same issue in multiple reviews is more likely real (record all roles under **Flagged by**).
2. **Severity** — security and data-loss findings default high until disproved.
3. **Scope fit** — in-scope for this change beats "nice refactor while we're here."

## Disprove before fixing

For each finding, briefly attempt to refute it:

- Is the code path actually reachable?
- Does existing auth/validation already cover it?
- Is the reviewer applying a pattern this project deliberately avoids?
- Is it pre-existing, unrelated to the diff?

If disproved → **Non-issues** with a one-line reason (not Optional, not Needs sign-off).

## Bucket findings

| Bucket | When | Examples |
|--------|------|----------|
| **Fix now** (→ Fixed) | Confirmed bug/security hole in the diff; missing test for new behavior; breaks stated acceptance criteria; dead code newly orphaned by the diff; focused dedupe of logic this diff introduced | IDOR in touched endpoint; unused export left by rename |
| **Non-issues** | Disproved on inspection; reviewer lacked project/user context; intentional convention; already covered elsewhere | "Missing" guard that already exists; style rule this repo rejects |
| **Optional (deferred)** | Valid, low behavioral risk, agent *could* implement, but out of scope / low leverage / only lightly related | Pre-existing duplication in a lightly touched file; rename preference; unused helper in an untouched file |
| **Needs sign-off** | Plausible and actionable, but auto-applying would change product intent, user-visible behavior, or requires a product/design choice | New rate limits; API status-code policy; large service split; feature the reviewers want that acceptance criteria never asked for |

### Needs sign-off kinds

Use these labels in the report (do **not** silently drop them as "out of scope"):

| Kind | Meaning |
|------|---------|
| **Product shift** | Changes goals, UX, contracts, or acceptance criteria beyond what the user locked in |
| **Behavior risk** | Technically doable, but may alter runtime behavior in unintended ways without confirmation |
| **Needs direction** | Several reasonable fixes; needs an explicit product/design choice before coding |

Product-shaped findings from reviewers are **not** a hard skip. Surface them under **Needs sign-off** so the user can scan and decide. Only auto-skip into **Optional** when the suggestion is clearly a nice-to-have with negligible product impact.

## Fix vs defer (detail)

| Fix now | Optional (deferred) | Needs sign-off |
|---------|---------------------|----------------|
| Confirmed bug or security hole in the diff | Pre-existing issue outside change scope | New cross-cutting concern (rate limits, caching, new auth scheme) not in the plan |
| Missing test for new behavior | Style preference with no project convention | API/UX behavior change with more than one defensible option |
| Breaks stated acceptance criteria | Refactor that doesn't reduce risk in this PR | Large structural split/rewrite that rewires lifetimes, DI, or public surface |
| Multiple reviewers agree on importance *and* scope fit | Single reviewer, low severity, still possibly useful later | Reviewers agree it's important but it expands product scope |
| Dead code newly orphaned by the diff (unused import, stale test, duplicate impl in touched file) | Pre-existing dead code outside the diff's scope | Removing/changing code that might be required by unclear product rules |
| Removing dead code is a one-line delete with no behavioral risk | Dead code removal requires wide refactor with unclear payoff | Behavior depends on feature-flag / migration / customer-facing contract |
| Focused refactor in a touched file that removes duplication **introduced by this diff** | Pre-existing bloat or duplication in untouched files | "While we're here" feature work reviewers invented |
| Consolidating parallel logic the diff just added | Repo-wide refactor or renames unrelated to the change | Anything that would surprise the user if it landed without asking |

## Dead code & cleanup triage

- **Fix in this change:** symbols the diff made unreachable; unused additions in the same PR; stale tests for deleted behavior; duplicate old implementation in a file the diff already edits; near-duplicate blocks the diff introduced that can be merged with a small, local extract or by reusing an existing helper already in the module.
- **Fix when cheap in touched files:** a function or component the diff expanded that is clearly overgrown and can be split or simplified without leaving the files already being edited.
- **Optional (deferred):** unused code elsewhere in the repo the diff didn't touch; pre-existing bloated files the diff only minorly touched; refactors with non-trivial blast radius but no product ambiguity — note file/symbol and a one-line suggested direction.
- **Needs sign-off:** cleanup that would change observable behavior, public API, or module boundaries the user may have intended to keep; splits/extractions that imply a new architecture.
- **Non-issues:** symbols used only via reflection, registries, or framework conventions the reviewer missed; "duplication" that is intentionally separate.
- **Disprove:** grep for string references, route/config registration, DI wiring, and test-only usage before treating an export as dead; confirm duplicated logic is actually parallel (not intentionally separate) before suggesting consolidation.

## Parallelizing fixes

Group independent fixes into chunks; one subagent per chunk preserves context. Do not parallelize fixes that touch the same files unless dependencies are explicit.

Never implement **Needs sign-off** items in the review loop. Report them; wait for the user.

## Convergence signals (nitpick drift)

Stop looping when reviewers:

- Suggest contradictory fixes for the same spot.
- Flag issues already fixed in the prior iteration.
- Shift to naming bikesheds or hypothetical futures with no current failure mode.
- Only re-litigate product/UX decisions — move those to **Needs sign-off** (or **Non-issues** if already locked by the user) and stop.
