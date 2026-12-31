import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { trainFromData } from '../agent/classifier.js';

const training = JSON.parse(readFileSync(new URL('../data/training.json', import.meta.url), 'utf8'));

test('T02/T03: held-out incident reports classify correctly', () => {
  const clf = trainFromData(training);
  let correct = 0;
  for (const t of training.heldOutTests) {
    const r = clf.classify(t.text);
    assert.equal(r.label, t.label, `expected ${t.label} for "${t.text}", got ${r.label}`);
    correct++;
  }
  assert.equal(correct, training.heldOutTests.length);
});

test('classifier: training samples are recognised (sanity, not a claimed accuracy)', () => {
  const clf = trainFromData(training);
  let correct = 0;
  for (const s of training.samples) if (clf.classify(s.text).label === s.label) correct++;
  // Training-set fit is reported as a measured number, not a product claim.
  console.log(`training-set fit: ${correct}/${training.samples.length}`);
  assert.ok(correct >= training.samples.length * 0.9, `training fit too low: ${correct}/${training.samples.length}`);
});

test('T04: unclear input asks for clarification and changes nothing', () => {
  const clf = trainFromData(training);
  const r = clf.classify('hmm maybe something');
  assert.equal(r.needsClarification, true);
  const r2 = clf.classify('the thing is broken');
  assert.equal(r2.needsClarification, true);
});
