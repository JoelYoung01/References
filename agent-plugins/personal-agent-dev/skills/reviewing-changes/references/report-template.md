# Report template

Emit this after validation passes (or note validation failures).

Do **not** collapse deferred findings into one flat "Skipped" list. Triage each finding into exactly one section below so the reader can scan decisions vs noise.

## Reply keys

Every finding row gets a short key so a follow-up can cite the row instead of restating it. Assign keys in table order, starting at 1 within each section. Do not renumber or reuse a key if a row is later dropped from the narrative — omit the row, do not shift later keys in a revision of the same report.

| Section | Key |
|---------|-----|
| Fixed | `F1`, `F2`, … |
| Non-issues | `N1`, `N2`, … |
| Optional (deferred) | `D1`, `D2`, … |
| Needs sign-off | `S1`, `S2`, … |

The Validation table has no keys. It is a command log, not a decision queue.

Under **Review summary**, add one line: `Reply with keys (F1, N2, D1, S3).`

## Structure

```markdown
## Review summary

[1–2 sentences: what was reviewed, how many iterations]

Reply with keys (`F1`, `N2`, `D1`, `S3`).

## Fixed

| Key | Severity | Problem | Fix | Why | Flagged by |
|-----|----------|---------|-----|-----|------------|
| F1 | Critical / Important / Minor | `[file/area]`: original state or what was wrong | What changed / new state | Why it mattered | Role[, Role…] |

## Non-issues

Findings that look real on a cold read but were closed after triage (missing context, already covered, intentional pattern).

| Key | Finding | Why closed | Flagged by |
|-----|---------|------------|------------|
| N1 | What was claimed (original concern) | Disproved reason (reachable path, existing guard, deliberate convention, etc.) | Role[, Role…] |

## Optional (deferred)

Valid improvements the agent *could* have made in this pass but left alone — out of scope, low leverage, or only loosely related to the change.

| Key | Issue | Suggestion | Why deferred | Flagged by |
|-----|-------|------------|--------------|------------|
| D1 | `[file/area]`: current state | Concrete proposed change | Scope / leverage / relevance reason | Role[, Role…] |

## Needs sign-off

Findings that are plausible and actionable but must not be auto-applied: product shifts, intentional-looking behavior, or changes that need a product/design decision first. Treat this section as the decision queue. **Needs direction** is a kind in this table, not its own section.

| Key | Kind | Issue | Suggestion | Why it needs a decision | Flagged by |
|-----|------|-------|------------|-------------------------|------------|
| S1 | Product shift / Behavior risk / Needs direction | `[file/area]`: current state | Concrete proposed change | What would change and what is ambiguous | Role[, Role…] |

## Validation

| Check | Result |
|-------|--------|
| `[command]` | pass \| fail — details if fail |
```

## Column rules

State the current condition and the change in separate columns. Do not join them with an arrow in one cell.

| Section | Current-state column | Change column |
|---------|----------------------|---------------|
| **Fixed** | **Problem** — what was wrong or how the code behaved before the fix, including file or area | **Fix** — what was applied and the resulting state |
| **Non-issues** | **Finding** — the claim as reviewed | **Why closed** — why it was not changed |
| **Optional (deferred)** | **Issue** — current state left in place | **Suggestion** — the change that was not applied |
| **Needs sign-off** | **Issue** — current state | **Suggestion** — the proposed change waiting on a decision |

Keep **Severity** on Fixed, **Kind** on Needs sign-off, and **Why** / **Why deferred** / **Why it needs a decision** as the rationale column. Those do not replace Problem, Issue, Fix, or Suggestion.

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

Omit a section entirely when it has no rows (do not leave empty tables). Prefer empty omission over "None." If a section is omitted, do not reserve its keys.

## Example (good)

```markdown
## Review summary

Reviewed auth middleware changes across 2 iterations (5 subagents each).

Reply with keys (`F1`, `N2`, `D1`, `S3`).

## Fixed

| Key | Severity | Problem | Fix | Why | Flagged by |
|-----|----------|---------|-----|-----|------------|
| F1 | Critical | `AuthController.cs`: endpoint accepted userId from body without verifying the caller owns the resource | Added a GetAuthorizedCompanyAsync ownership check before the write | IDOR on a caller-supplied id | Security, Correctness |
| F2 | Important | `auth-middleware.test.ts`: expired-token path had no test | Added an expired-token test | New auth path shipped untested | Tests, Correctness |
| F3 | Important | `billing-utils.ts`: `formatLegacyTotal` remained after the refactor, still imported by a caller | Removed the unused export and the stale caller import | Dead code orphaned by this diff | Dead code & cleanup |
| F4 | Important | `chat-api.ts`: stream and poll endpoints each had their own copy of the error-mapping block | Extracted a shared `mapChatApiError` | Duplication introduced by this diff | Architecture, Dead code & cleanup |

## Non-issues

| Key | Finding | Why closed | Flagged by |
|-----|---------|------------|------------|
| N1 | Missing CSRF token on the logout JSON endpoint | API uses bearer cookies + same-site; project deliberately omits CSRF on this route | Security |
| N2 | `parseToken` should be extracted to a shared util | Already shared via `token-utils.ts`; reviewer missed the existing helper | Architecture |
| N3 | Always-visible edit affordance next to group chips | Reviewers preferred discoverability/touch; user locked hover-only pencil for this UI | UX / data, Architecture |
| N4 | Em dash placeholder in empty Groups cells | Reviewers preferred table consistency; user locked blank empty cells | UX / data |

## Optional (deferred)

| Key | Issue | Suggestion | Why deferred | Flagged by |
|-----|-------|------------|--------------|------------|
| D1 | `OrdersController.cs`: handler is named `HandleRequest` while nearby handlers use `Process*` | Rename `HandleRequest` to `ProcessRequest` | Naming preference; no project convention | Architecture |
| D2 | `LegacyAuthFilter.cs`: token parsing is duplicated inline | Extract a shared token-parsing helper | Valid refactor but pre-existing duplication; file only lightly touched | Dead code & cleanup |
| D3 | `LegacyBillingService.cs`: an unused helper is still exported | Remove the unused helper | Pre-existing dead code; file untouched by this diff | Dead code & cleanup |

## Needs sign-off

| Key | Kind | Issue | Suggestion | Why it needs a decision | Flagged by |
|-----|------|-------|------------|-------------------------|------------|
| S1 | Product shift | Logout endpoint has no rate limit | Add rate limiting on logout | Not in acceptance criteria; changes public API behavior and ops assumptions | Security, Integration |
| S2 | Behavior risk | `ChatService.cs` is ~800 lines after this PR and owns both streaming and persistence | Split into streaming vs persistence services | Split is valuable but rewires lifetimes and DI — confirm the intended shape | Architecture, Dead code & cleanup |
| S3 | Needs direction | Resource ownership failure currently returns 403 | Return 404 instead of 403 when the caller fails the ownership check | Both are defensible; security prefers 404 to limit enumeration, and the rest of the API uses 403 | Security, Contracts |

## Validation

| Check | Result |
|-------|--------|
| `dotnet test Portal.Server.UnitTests` | pass |
| `pnpm lint` | pass |
```
