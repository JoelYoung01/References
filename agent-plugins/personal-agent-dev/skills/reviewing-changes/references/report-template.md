# Report template

Emit this after validation passes (or note validation failures).

Do **not** collapse deferred findings into one flat "Skipped" list. Triage each finding into exactly one section below so the reader can scan decisions vs noise.

## Structure

```markdown
## Review summary

[1–2 sentences: what was reviewed, how many iterations]

## Fixed

| Severity | Change | Why | Flagged by |
|----------|--------|-----|------------|
| Critical / Important / Minor | `[file/area]`: what was wrong → what changed | Why it mattered | Role[, Role…] |

## Non-issues

Findings that look real on a cold read but were closed after triage (missing context, already covered, intentional pattern).

| Finding | Why closed | Flagged by |
|---------|------------|------------|
| Short description | Disproved reason (reachable path, existing guard, deliberate convention, etc.) | Role[, Role…] |

## Optional (deferred)

Valid improvements the agent *could* have made in this pass but left alone — out of scope, low leverage, or only loosely related to the change.

| Suggestion | Why deferred | Flagged by |
|------------|--------------|------------|
| Concrete suggestion | Scope / leverage / relevance reason | Role[, Role…] |

## Needs sign-off

Findings that are plausible and actionable but must not be auto-applied: product shifts, intentional-looking behavior, or changes that need a product/design decision first. Treat this section as the decision queue.

| Kind | Suggestion | Why it needs a decision | Flagged by |
|------|------------|-------------------------|------------|
| Product shift / Behavior risk / Needs direction | Concrete suggestion | What would change and what is ambiguous | Role[, Role…] |

## Validation

| Check | Result |
|-------|--------|
| `[command]` | pass \| fail — details if fail |
```

## Section rules

| Section | Put here when… | Do not put here… |
|---------|----------------|------------------|
| **Fixed** | Coordinating agent confirmed and applied the fix | Nitpicks that should never have been implemented |
| **Non-issues** | Finding was disproved, reviewers lacked project/user context, **or** finding undoes a locked product/UX decision | Anything still worth doing later, or undecided product questions (those go in Needs sign-off) |
| **Optional (deferred)** | Valid, low-risk, agent could implement, but chose not to for scope/relevance | Product or behavior questions that need a human call |
| **Needs sign-off** | Doing it would change product intent, user-visible behavior, or requires deeper direction | Pure false positives (those go in Non-issues) |

**Needs sign-off kinds:**

- **Product shift** — changes goals, UX, API contract, or acceptance criteria beyond what the user locked in.
- **Behavior risk** — technically doable, but could alter runtime behavior in ways that may be unintended without confirmation.
- **Needs direction** — multiple reasonable fixes; needs a product/design choice before coding.

**Flagged by:** use short roster role names (`Security`, `Correctness`, `Dead code & cleanup`, …). List every reviewer that raised the same issue — multi-flag consensus is a ranking signal.

Omit a section entirely when it has no rows (do not leave empty tables). Prefer empty omission over "None."

## Example (good)

```markdown
## Review summary

Reviewed auth middleware changes across 2 iterations (5 subagents each).

## Fixed

| Severity | Change | Why | Flagged by |
|----------|--------|-----|------------|
| Critical | `AuthController.cs`: endpoint accepted userId from body without verifying caller owns resource → added GetAuthorizedCompanyAsync check | IDOR on caller-supplied id | Security, Correctness |
| Important | `auth-middleware.test.ts`: no test for expired token edge case → added test | New auth path shipped untested | Tests, Correctness |
| Important | `billing-utils.ts`: old `formatLegacyTotal` left after refactor → removed unused export and stale import in caller | Dead code orphaned by this diff | Dead code & cleanup |
| Important | `chat-api.ts`: duplicate error-mapping blocks for stream and poll endpoints → extracted shared `mapChatApiError` | Duplication introduced by this diff | Architecture, Dead code & cleanup |

## Non-issues

| Finding | Why closed | Flagged by |
|---------|------------|------------|
| Missing CSRF token on logout JSON endpoint | API uses bearer cookies + same-site; project deliberately omits CSRF on this route | Security |
| `parseToken` should be extracted to shared util | Already shared via `token-utils.ts`; reviewer missed existing helper | Architecture |
| Always-visible edit affordance next to group chips | Reviewers preferred discoverability/touch; user locked hover-only pencil for this UI | UX / data, Architecture |
| Em dash placeholder in empty Groups cells | Reviewers preferred table consistency; user locked blank empty cells | UX / data |

## Optional (deferred)

| Suggestion | Why deferred | Flagged by |
|------------|--------------|------------|
| Rename `HandleRequest` to `ProcessRequest` | Naming preference; no project convention | Architecture |
| Extract helper for token parsing in `LegacyAuthFilter.cs` | Valid refactor but pre-existing duplication; file only lightly touched | Dead code & cleanup |
| Remove unused helper in `LegacyBillingService.cs` | Pre-existing dead code; file untouched by this diff | Dead code & cleanup |

## Needs sign-off

| Kind | Suggestion | Why it needs a decision | Flagged by |
|------|------------|-------------------------|------------|
| Product shift | Add rate limiting on logout | Not in acceptance criteria; changes public API behavior and ops assumptions | Security, Integration |
| Behavior risk | Split `ChatService.cs` (~800 lines) into streaming vs persistence | File grew in this PR; split is valuable but rewires lifetimes and DI — confirm intended shape | Architecture, Dead code & cleanup |
| Needs direction | Return 404 vs 403 when caller fails resource ownership check | Both are defensible; security prefers 404 for enumeration, current API uses 403 elsewhere | Security, Contracts |

## Validation

| Check | Result |
|-------|--------|
| `dotnet test Portal.Server.UnitTests` | pass |
| `pnpm lint` | pass |
```
