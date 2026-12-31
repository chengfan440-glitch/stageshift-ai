// World state: rooms, events, faults, current assignment, and audit memory.

export function createState(scenario) {
  return {
    rooms: JSON.parse(JSON.stringify(scenario.rooms)),
    events: JSON.parse(JSON.stringify(scenario.events)),
    assignment: { ...scenario.initialAssignment },
    faults: [], // {roomId, equipment, reportedAt, reportText}
    history: [], // audit trail entries
    createdAt: new Date().toISOString(),
  };
}

export function resetState(state, scenario) {
  const fresh = createState(scenario);
  state.rooms = fresh.rooms; state.events = fresh.events;
  state.assignment = fresh.assignment; state.faults = fresh.faults; state.history = fresh.history;
  return state;
}

export function logEvent(state, entry) {
  state.history.push({ at: new Date().toISOString(), ...entry });
  return entry;
}
