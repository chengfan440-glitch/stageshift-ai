# StageShift AI — Architecture

## Module diagram

```text
              Incident Report (free text + room)
                             │
                             ▼
                   ┌──────────────────┐
                   │ Perception Agent │
                   │ Naive Bayes      │  agent/classifier.js
                   │ PROJECTOR_DOWN / │  trained on data/training.json
                   │ MICROPHONE_DOWN /│  (54 labelled samples)
                   │ OTHER            │
                   └────────┬─────────┘
                            ▼
                   ┌──────────────────┐
                   │   World State    │  agent/state.js
                   │ rooms / events / │  data/scenario.json
                   │ faults / assign. │
                   └────────┬─────────┘
                            ▼
                   ┌──────────────────┐
               ┌──►│     Planner      │  agent/planner.js
               │   │ enumerate all    │  candidates ordered by
               │   │ assignments      │  fewest moved events
               │   └────────┬─────────┘
               │            ▼
               │   ┌──────────────────┐
               │   │    Verifier      │  agent/verifier.js
               │   │ independent hard │  capacity / equipment /
               │   │ constraint check │  working equipment /
               │   └────────┬─────────┘  room conflict
               │            │
               └── reject ──┤
                  + reason  │ pass
                            ▼
                   ┌──────────────────┐
                   │ Action + Memory  │  agent/agent.js
                   │ apply only if    │  audit trail in state.history
                   │ verified; log    │
                   └──────────────────┘
```

The agent loop is **observe → understand → update state → plan → verify → feedback/replan → execute → record**. The verifier is a separate module that knows nothing about the planner's search; it only answers "does this assignment satisfy every hard constraint?". The planner therefore cannot smuggle an invalid plan past verification, and `applyPlan` re-verifies before mutating state.

## The optimisation objective

Minimise the number of moved events subject to all hard constraints:

```
min Σ 1(new_room[i] ≠ old_room[i])
```

With 3 rooms there are 3! = 6 complete assignments. Candidates are sorted by move count ascending and verified in that order, so the first feasible candidate is provably minimal-disruption within this problem scope.

## The model

- **Type:** Multinomial Naive Bayes, implemented from scratch in `agent/classifier.js` (word + bigram features, Laplace smoothing α=1).
- **Classes:** `PROJECTOR_DOWN`, `MICROPHONE_DOWN`, `OTHER`.
- **Training data:** `data/training.json` — 54 hand-written English incident reports (20 projector / 18 microphone / 16 other), plus 6 held-out test sentences that are **not** in the training set. The held-out set is classified correctly (verified by `tests/classifier.test.js`).
- **Uncertainty handling:** if fewer than 2 known tokens are present, or the margin between the top two class log-probabilities is below 1.0, the agent asks for clarification and changes nothing. `OTHER` reports are logged but never trigger replanning.
- **What we do not claim:** no accuracy percentage is quoted as a product claim — the only numbers reported are the reproducible test counts from `npm test`.

## Demo scenario (simulated data)

| Room | Capacity | Equipment | Event | Attendees | Requires |
|---|---|---|---|---|---|
| Hall A | 80 | projector | AI Keynote | 60 | projector |
| Hall B | 70 | projector, microphone | Founder Panel | 30 | microphone |
| Hall C | 40 | microphone | Networking | 20 | — |

- **Incident 1:** Hall A projector fails. Naive swap A↔B is rejected (Hall A has no microphone, Founder Panel requires one). Verified solution: Keynote A→B, Panel B→C, Networking C→A (3 moves, minimal).
- **Incident 2:** Hall B projector also fails. No room with a working projector can host the 60-person Keynote (Hall C seats 40 and has no projector). The agent returns **no feasible schedule** and leaves the applied schedule untouched.

## Configuration

None. No environment variables, no API keys, no backend, no build step. Serve the directory with any static file server; all resources use relative paths and work under a project sub-path (GitHub Pages).

## Limitations

- Single time slot; at most 6 rooms by design (exhaustive search, n! candidates).
- Two fault types (projector, microphone) plus an OTHER bucket.
- The classifier is small and domain-specific; ambiguous or multi-fault reports trigger clarification rather than a guess.
- State lives in page memory; Reset restores the initial scenario. No persistence is claimed.
- Future work (not implemented): multi-slot scheduling, a constraint solver for larger venues, more fault classes and languages, persistent audit export.

## Verification

`npm test` — 18 tests (see `verify-report.md` at the repository root for the T01–T17 checklist, including the browser end-to-end runs and the video check).
