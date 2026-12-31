import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verifyAssignment } from '../agent/verifier.js';

const rooms = [
  { id: 'hall-a', name: 'Hall A', capacity: 80, equipment: ['projector'] },
  { id: 'hall-b', name: 'Hall B', capacity: 70, equipment: ['projector', 'microphone'] },
  { id: 'hall-c', name: 'Hall C', capacity: 40, equipment: ['microphone'] },
];
const events = [
  { id: 'keynote', name: 'AI Keynote', attendees: 60, requires: ['projector'] },
  { id: 'panel', name: 'Founder Panel', attendees: 30, requires: ['microphone'] },
  { id: 'networking', name: 'Networking', attendees: 20, requires: [] },
];

test('T01: initial scenario satisfies all constraints', () => {
  const r = verifyAssignment({ keynote: 'hall-a', panel: 'hall-b', networking: 'hall-c' }, rooms, events, []);
  assert.equal(r.ok, true, JSON.stringify(r.violations));
});

test('T05: capacity violation is rejected', () => {
  const r = verifyAssignment({ keynote: 'hall-c', panel: 'hall-b', networking: 'hall-a' }, rooms, events, []);
  assert.equal(r.ok, false);
  assert.ok(r.violations.some((v) => v.type === 'CAPACITY'));
});

test('T06: missing equipment is rejected (naive A<->B swap)', () => {
  // Panel needs a microphone; Hall A has none.
  const r = verifyAssignment({ keynote: 'hall-b', panel: 'hall-a', networking: 'hall-c' }, rooms, events, []);
  assert.equal(r.ok, false);
  assert.ok(r.violations.some((v) => v.type === 'MISSING_EQUIPMENT'));
});

test('T06b: down equipment is rejected', () => {
  const r = verifyAssignment(
    { keynote: 'hall-a', panel: 'hall-b', networking: 'hall-c' },
    rooms, events, [{ roomId: 'hall-a', equipment: 'projector' }],
  );
  assert.equal(r.ok, false);
  assert.ok(r.violations.some((v) => v.type === 'EQUIPMENT_DOWN'));
});

test('T07: duplicate room assignment is rejected', () => {
  const r = verifyAssignment({ keynote: 'hall-b', panel: 'hall-b', networking: 'hall-c' }, rooms, events, []);
  assert.equal(r.ok, false);
  assert.ok(r.violations.some((v) => v.type === 'ROOM_CONFLICT'));
});

test('T08b: the three-room rotation passes verification', () => {
  const r = verifyAssignment(
    { keynote: 'hall-b', panel: 'hall-c', networking: 'hall-a' },
    rooms, events, [{ roomId: 'hall-a', equipment: 'projector' }],
  );
  assert.equal(r.ok, true, JSON.stringify(r.violations));
});
