// Deterministic minimal-disruption planner.
// Enumerates every complete assignment (n! permutations), sorts by number of
// moved events ascending, and asks the independent verifier about each one
// until the first feasible assignment is found. The first feasible one is
// therefore provably minimal-disruption within this problem scope.

import { verifyAssignment } from './verifier.js';

export function allPermutations(items) {
  if (items.length <= 1) return [items.slice()];
  const out = [];
  for (let i = 0; i < items.length; i++) {
    const rest = items.slice(0, i).concat(items.slice(i + 1));
    for (const p of allPermutations(rest)) out.push([items[i], ...p]);
  }
  return out;
}

export function planReassignment(currentAssignment, rooms, events, faults) {
  const roomIds = rooms.map((r) => r.id);
  const candidates = [];
  let examined = 0;
  for (const perm of allPermutations(roomIds)) {
    const assignment = {};
    events.forEach((ev, i) => { assignment[ev.id] = perm[i]; });
    const moves = events.filter((ev) => assignment[ev.id] !== currentAssignment[ev.id]).length;
    candidates.push({ assignment, moves });
  }
  // Sort by moves ascending; ties broken by stable room order for determinism.
  candidates.sort((a, b) => a.moves - b.moves);
  const rejected = [];
  for (const c of candidates) {
    examined++;
    const result = verifyAssignment(c.assignment, rooms, events, faults);
    if (result.ok) {
      return { feasible: true, assignment: c.assignment, moves: c.moves, examined, totalCandidates: candidates.length, rejected };
    }
    rejected.push({ assignment: c.assignment, moves: c.moves, violations: result.violations });
  }
  return { feasible: false, assignment: null, moves: null, examined, totalCandidates: candidates.length, rejected };
}
