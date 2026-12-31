// StageShift agent loop:
// perceive (classify) -> update world state -> plan (enumerate, min moves)
// -> verify (independent) -> act / report no-solution -> remember (audit trail).

import { verifyAssignment } from './verifier.js';
import { planReassignment } from './planner.js';
import { logEvent } from './state.js';

export const EQUIPMENT_FOR_LABEL = {
  PROJECTOR_DOWN: 'projector',
  MICROPHONE_DOWN: 'microphone',
};

export function runIncident(state, classifier, roomId, text) {
  const trace = [];
  const room = state.rooms.find((r) => r.id === roomId);
  if (!room) return { status: 'error', message: `Unknown room: ${roomId}`, trace };
  if (!text || !text.trim()) return { status: 'clarification', message: 'Please describe what went wrong.', trace };

  const classification = classifier.classify(text);
  trace.push({ step: 'classify', label: classification.label, margin: +classification.margin.toFixed(2), evidence: classification.evidence, knownTokens: classification.knownTokenCount });
  logEvent(state, { type: 'incident_reported', roomId, text, classification: classification.label });

  if (classification.needsClarification) {
    const msg = `I could not confidently identify the fault from that report (best guess: ${classification.label}, margin ${classification.margin.toFixed(2)}). Please say which equipment failed — for example, "the projector stopped working" or "the microphone went silent" — and in which room. No schedule was changed.`;
    trace.push({ step: 'clarify', reason: 'low confidence / too little evidence' });
    logEvent(state, { type: 'clarification_requested', roomId, text });
    return { status: 'clarification', message: msg, classification, trace };
  }
  if (classification.label === 'OTHER') {
    const msg = `This looks like a general issue, not an equipment failure I can replan around (${classification.label}). No schedule was changed. Please contact the venue team, or report a projector or microphone fault.`;
    trace.push({ step: 'no_action', reason: 'OTHER class' });
    logEvent(state, { type: 'other_issue_noted', roomId, text });
    return { status: 'other', message: msg, classification, trace };
  }

  const equipment = EQUIPMENT_FOR_LABEL[classification.label];
  const already = state.faults.find((f) => f.roomId === roomId && f.equipment === equipment);
  if (already) {
    const msg = `${room.name}'s ${equipment} is already reported down. The current schedule already accounts for it; no duplicate change was made.`;
    trace.push({ step: 'duplicate', reason: 'fault already recorded' });
    logEvent(state, { type: 'duplicate_report', roomId, equipment });
    return { status: 'duplicate', message: msg, classification, trace };
  }

  state.faults.push({ roomId, equipment, reportedAt: new Date().toISOString(), reportText: text });
  trace.push({ step: 'state_updated', fault: `${room.name} ${equipment} down` });
  logEvent(state, { type: 'fault_recorded', roomId, equipment });

  const plan = planReassignment(state.assignment, state.rooms, state.events, state.faults);
  trace.push({ step: 'search', examined: plan.examined, totalCandidates: plan.totalCandidates, rejected: plan.rejected.length });
  for (const r of plan.rejected.slice(0, 4)) {
    trace.push({ step: 'candidate_rejected', moves: r.moves, reasons: r.violations.map((v) => v.detail) });
  }

  if (!plan.feasible) {
    const reasons = plan.rejected.length
      ? plan.rejected[0].violations.map((v) => v.detail).join(' ')
      : 'No candidate assignment satisfies all constraints.';
    const msg = `No feasible schedule exists. ${room.name}'s ${equipment} is down and every reassignment violates a hard constraint (for example: ${reasons}). I will not invent a schedule that breaks a constraint.`;
    trace.push({ step: 'no_solution' });
    logEvent(state, { type: 'no_solution', roomId, equipment, examined: plan.examined });
    return { status: 'no_solution', message: msg, classification, plan, trace };
  }

  const changes = state.events
    .filter((ev) => plan.assignment[ev.id] !== state.assignment[ev.id])
    .map((ev) => ({ event: ev.id, eventName: ev.name, from: state.assignment[ev.id], to: plan.assignment[ev.id] }));
  const check = verifyAssignment(plan.assignment, state.rooms, state.events, state.faults);
  trace.push({ step: 'verified', ok: check.ok, moves: plan.moves });
  logEvent(state, { type: 'plan_found', moves: plan.moves, changes });
  return { status: 'plan_ready', message: `Found a verified schedule with ${plan.moves} move(s).`, classification, plan, changes, trace };
}

export function applyPlan(state, plan) {
  if (!plan || !plan.feasible) return false;
  const check = verifyAssignment(plan.assignment, state.rooms, state.events, state.faults);
  if (!check.ok) return false; // never apply an unverified plan
  const before = { ...state.assignment };
  state.assignment = { ...plan.assignment };
  logEvent(state, { type: 'plan_applied', before, after: { ...state.assignment } });
  return true;
}

export function currentScheduleStatus(state) {
  return verifyAssignment(state.assignment, state.rooms, state.events, state.faults);
}
