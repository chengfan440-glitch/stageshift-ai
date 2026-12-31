// Independent constraint verifier. Knows nothing about the planner's search:
// it only answers "does this assignment satisfy every hard constraint?"
// Constraints: capacity, required equipment is present AND working, one room per event.

export function verifyAssignment(assignment, rooms, events, faults) {
  const violations = [];
  const roomById = new Map(rooms.map((r) => [r.id, r]));
  const usedRooms = new Set();
  for (const ev of events) {
    const roomId = assignment[ev.id];
    if (!roomId) { violations.push({ event: ev.id, type: 'UNASSIGNED', detail: `${ev.name} has no room.` }); continue; }
    if (usedRooms.has(roomId)) {
      violations.push({ event: ev.id, type: 'ROOM_CONFLICT', detail: `${roomById.get(roomId)?.name || roomId} is assigned to more than one event.` });
    }
    usedRooms.add(roomId);
    const room = roomById.get(roomId);
    if (!room) { violations.push({ event: ev.id, type: 'UNKNOWN_ROOM', detail: `Room ${roomId} does not exist.` }); continue; }
    if (ev.attendees > room.capacity) {
      violations.push({ event: ev.id, type: 'CAPACITY', detail: `${ev.name} has ${ev.attendees} attendees but ${room.name} seats ${room.capacity}.` });
    }
    for (const req of ev.requires) {
      if (!room.equipment.includes(req)) {
        violations.push({ event: ev.id, type: 'MISSING_EQUIPMENT', detail: `${room.name} has no ${req}, but ${ev.name} requires it.` });
      } else if (faults.some((f) => f.roomId === roomId && f.equipment === req)) {
        violations.push({ event: ev.id, type: 'EQUIPMENT_DOWN', detail: `${room.name}'s ${req} is reported down, but ${ev.name} requires it.` });
      }
    }
  }
  return { ok: violations.length === 0, violations };
}
