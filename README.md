# StageShift AI

**An autonomous replanning agent for live events.**

> When equipment fails at a live event, StageShift understands the incident, replans the schedule, verifies every constraint, and explains the smallest possible disruption.

Built for the **Zyrelyx Global AI Hackathon** (Devpost 32231).

## What it does

A projector dies ten minutes before a keynote. StageShift:

1. **Understands** the incident report with a local text-classification model (Multinomial Naive Bayes, trained on 54 labelled incident reports — no LLM, no API).
2. **Replans** by enumerating every possible room assignment, ordered by fewest moved events (minimal disruption).
3. **Verifies** every candidate with an independent constraint checker (capacity, required equipment, working equipment, one room per event) and explains each rejection.
4. **Acts only on verified plans** — and when no schedule can satisfy the constraints, it says so instead of inventing one.

Demo scenario (all data simulated, fictional conference): Hall A projector fails → the intuitive A↔B swap is rejected (Hall A has no microphone for the Founder Panel) → the agent finds the verified three-room rotation A→B, B→C, C→A. A second projector failure in Hall B correctly returns **no feasible schedule**.

## Run it

No build step, no backend, no API key, no environment variables.

```bash
# any static file server, e.g.:
python3 -m http.server 8000
# then open http://localhost:8000/
```

Or open `index.html` through any static host (GitHub Pages works as-is; all resources use relative paths).

## Try the demo

1. Select **Hall A** and type (or pick the chip): *"The projector stopped working and the slides are no longer visible"*.
2. Click **Run agent** — watch the activity log: classification, rejected candidates with reasons, verified plan.
3. Click **Apply schedule** to see the rooms update.
4. Now report a second failure in **Hall B** (*"The projector in Hall B has also stopped working"*) — the agent returns no feasible schedule.
5. **Reset demo** restores the original scenario. Unclear reports ask for clarification and change nothing.

## Architecture

See [docs/architecture.md](docs/architecture.md) for the module diagram, model source, and limitations.

| Module | File | Role |
|---|---|---|
| Perception | `agent/classifier.js` | Multinomial Naive Bayes, 3 classes: `PROJECTOR_DOWN`, `MICROPHONE_DOWN`, `OTHER` |
| World state | `agent/state.js` | Rooms, events, faults, assignment, audit trail |
| Planner | `agent/planner.js` | Exhaustive enumeration ordered by fewest moves |
| Verifier | `agent/verifier.js` | Independent hard-constraint checker |
| Agent loop | `agent/agent.js` | Perceive → update state → plan → verify → act / report no-solution → remember |

## Tests

```bash
npm test   # node --test, 18 tests, 0 failures expected
```

Tests cover the initial scenario, both fault types, clarification on unclear input, all three rejection classes (capacity / missing equipment / room conflict), the correct three-room rotation, double-fault no-solution, planner minimality against an independent brute-force enumeration, duplicate reports, and Reset.

## Limitations (disclosed, not hidden)

- Single time slot, three rooms, projector/microphone faults only.
- Exhaustive search is capped in scope by design (3 rooms = 6 candidates); larger venues would need a constraint solver.
- The classifier is a small supervised model trained on 54 hand-written samples; it asks for clarification when evidence is thin instead of guessing.
- All demo data is simulated; no real event, venue, or attendee data is used.
- No user counts, accuracy claims, time-saved figures, or customer feedback are claimed anywhere in this project — only measured test results that can be reproduced with `npm test`.

## Cost

$0. Static site, no backend, no external API, no API key.
