// Unit test for the detail bubble's course surface (src/khufu/bubble.js): the stones the gangs
// stand on, as drawn at the frame's time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Bubble } from '../../src/khufu/bubble.js';

// a course of 2 × 2 cells of 1 m, one sector: its Giza stones claimed in cell order
const L = { ci: 7, n: 2, cell: 1, hw: 1, y0: 10, h: 0.8, sectors: 1, cells: [0, 1, 2, 3], off: [0, 4], heavy: new Float32Array(0), openings: [] };

test('a stone on its way stands in its place from when it arrives, with the claims unchanged', () => {
  const b = new Bubble({ add() {} });
  // two stones claimed; the second still being moved to its cell until t = 100
  b.setCourse(L, { ci: 7, t: 50, gClaim: [2], tClaim: [0], heavyState: [], work: [[0, 0, 1, 100]] });
  assert.deepEqual([...b.surfaceAt(60).set], [1, 0, 0, 0], 'before it arrives: only the first stone');
  // later frames, no new reply from the worker (the same claims): it arrives at t = 100
  assert.deepEqual([...b.surfaceAt(99.5).set], [1, 0, 0, 0]);
  assert.deepEqual([...b.surfaceAt(100.5).set], [1, 1, 0, 0], 'after it arrives: both');
  // and back again on a seek back
  assert.deepEqual([...b.surfaceAt(80).set], [1, 0, 0, 0]);
});

test('the surface is kept while nothing it depends on changes', () => {
  const b = new Bubble({ add() {} });
  b.setCourse(L, { ci: 7, t: 50, gClaim: [2], tClaim: [0], heavyState: [], work: [[0, 0, 1, 100]] });
  const s = b.surfaceAt(60);
  assert.equal(b.surfaceAt(70), s);
  b.setCourse(L, { ci: 7, t: 70, gClaim: [2], tClaim: [0], heavyState: [], work: [[0, 0, 1, 100]] }); // (the next reply, the same)
  assert.equal(b.surfaceAt(75), s);
  b.setCourse(null, null);
  assert.equal(b.surfaceAt(80), null);
});
