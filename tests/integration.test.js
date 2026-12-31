import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { trainFromData } from '../agent/classifier.js';
import { createState, resetState } from '../agent/state.js';
import { runIncident, applyPlan, currentScheduleStatus } from '../agent/agent.js';
import { planReassignment, allPermutations } from '../agent/planner.js';
import { verifyAssignment } from '../agent/verifier.js';

const scenario = JSON.parse(readFileSync(new URL('../data/scenario.json', import.meta.url), 'utf8'));
const training = JSON.parse(readFileSync(new URL('../data/training.json', import.meta.url), 'utf8'));

function fresh() {
  return { state: createState(scenario), clf: trainFromData(training) };
}

test('T01: initial schedule is valid', () => {
  const { state } = fresh();
  assert.equal(currentScheduleStatus(state).ok, true);
});

test('T02: projector fault is recognised and the fault is recorded', () => {
  const { state, clf } = fresh();
  const r = runIncident(state, clf, 'hall-a', 'The projector stopped working and the slides are no longer visible');
  assert.equal(r.classification.label, 'PROJECTOR_DOWN');
  assert.equal(state.faults.length, 1);
  assert.equal(state.faults[0].equipment, 'projector');
});

test('T03: microphone fault is recognised', () => {
  const { state, clf } = fresh();
  const r = runIncident(state, clf, 'hall-b', 'The microphone went silent and nobody can hear the speaker');
  assert.equal(r.classification.label, 'MICROPHONE_DOWN');
  assert.equal(r.status, 'plan_ready'); // mic fault in B: panel can move to C, keynote stays
});

test('T04: unknown input asks for clarification and changes nothing', () => {
  const { state, clf } = fresh();
  const before = JSON.stringify(state.assignment);
  const r = runIncident(state, clf, 'hall-a', 'hmm maybe something');
  assert.equal(r.status, 'clarification');
  assert.equal(state.faults.length, 0);
  assert.equal(JSON.stringify(state.assignment), before);
});

test('T08: Hall A projector failure yields the correct three-room rotation', () => {
  const { state, clf } = fresh();
  const r = runIncident(state, clf, 'hall-a', 'The projector stopped working and the slides are no longer visible');
  assert.equal(r.status, 'plan_ready');
  assert.deepEqual(r.plan.assignment, { keynote: 'hall-b', panel: 'hall-c', networking: 'hall-a' });
  assert.equal(r.plan.moves, 3);
  assert.ok(applyPlan(state, r.plan));
  assert.equal(currentScheduleStatus(state).ok, true);
  // The naive A<->B swap must appear among the rejected candidates.
  const swap = r.plan.rejected.find((c) => c.assignment.keynote === 'hall-b' && c.assignment.panel === 'hall-a');
  assert.ok(swap, 'naive swap should have been examined and rejected');
  assert.ok(swap.violations.some((v) => v.type === 'MISSING_EQUIPMENT'));
});

test('T09: double projector failure returns no solution and applies nothing', () => {
  const { state, clf } = fresh();
  const r1 = runIncident(state, clf, 'hall-a', 'The projector stopped working and the slides are no longer visible');
  assert.equal(r1.status, 'plan_ready');
  assert.ok(applyPlan(state, r1.plan));
  const before = JSON.stringify(state.assignment);
  const r2 = runIncident(state, clf, 'hall-b', 'The projector in Hall B has also stopped working, the screen is black');
  assert.equal(r2.status, 'no_solution');
  assert.equal(r2.plan.feasible, false);
  assert.equal(JSON.stringify(state.assignment), before, 'no-solution must not change the schedule');
});

test('T10: planner minimum matches an independent brute-force enumeration', () => {
  const { state, clf } = fresh();
  runIncident(state, clf, 'hall-a', 'The projector stopped working and the slides are no longer visible');
  const plan = planReassignment(state.assignment, state.rooms, state.events, state.faults);
  // Independent enumeration: all 6 permutations, min moves among verified-feasible.
  let best = Infinity;
  for (const perm of allPermutations(state.rooms.map((r) => r.id))) {
    const a = {}; state.events.forEach((ev, i) => { a[ev.id] = perm[i]; });
    if (verifyAssignment(a, state.rooms, state.events, state.faults).ok) {
      const moves = state.events.filter((ev) => a[ev.id] !== state.assignment[ev.id]).length;
      best = Math.min(best, moves);
    }
  }
  assert.equal(plan.moves, best);
  // Search stops at the first feasible candidate: 0-move + three 2-move
  // candidates are rejected, the first 3-move rotation succeeds.
  assert.equal(plan.examined, 5);
  assert.equal(plan.totalCandidates, 6);
});

test('T11: duplicate report of the same fault is harmless', () => {
  const { state, clf } = fresh();
  const r1 = runIncident(state, clf, 'hall-a', 'The projector stopped working and the slides are no longer visible');
  assert.equal(r1.status, 'plan_ready');
  const r2 = runIncident(state, clf, 'hall-a', 'The projector is still broken, no image at all');
  assert.equal(r2.status, 'duplicate');
  assert.equal(state.faults.length, 1);
});

test('T12: Reset restores the original scenario', () => {
  const { state, clf } = fresh();
  const r = runIncident(state, clf, 'hall-a', 'The projector stopped working and the slides are no longer visible');
  applyPlan(state, r.plan);
  resetState(state, scenario);
  assert.deepEqual(state.assignment, scenario.initialAssignment);
  assert.equal(state.faults.length, 0);
  assert.equal(state.history.length, 0);
  assert.equal(currentScheduleStatus(state).ok, true);
});
