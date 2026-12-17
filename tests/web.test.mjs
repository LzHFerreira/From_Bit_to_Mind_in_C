// Tests for web/verify.js and web/player.js against real recordings written by
// `ctest --test-dir build` (build/example_*.jsonl, default parameters).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DOCUMENTED_INITIAL, Player, unfold } from '../web/player.js';
import { verify } from '../web/verify.js';

const recording = (name) => readFileSync(new URL(`../build/example_${name}.jsonl`, import.meta.url), 'utf8')
  .trim().split('\n').map((line) => JSON.parse(line));
const run = (name) => ({ ok: true, events: recording(name) });
const none = { forwards: null, x: null, y: null, heading: null, segments: null };
const statuses = (checks) => checks.map((c) => c.status);

test('square, triangle and polygon pass their independent expectations', () => {
  for (const [name, spec, params] of [['square', { sides: 4 }, {}], ['triangle', { sides: 3 }, {}], ['polygon', { sides_param: 'sides' }, { sides: 5 }]]) {
    const checks = verify(run(name), spec, params, none);
    assert.equal(checks.length, 7, name);
    assert.deepEqual(new Set(statuses(checks)), new Set(['PASS']), name);
    assert.ok(checks.every((c) => c.evidence && c.tolerance), name);
  }
});

test('a polygon checked against a different chosen side count fails', () => {
  assert.ok(statuses(verify(run('polygon'), { sides_param: 'sides' }, { sides: 6 }, none)).includes('FAIL'));
  assert.ok(statuses(verify(run('square'), { sides: 3 }, {}, none)).includes('FAIL'));
});

test('deliberately incorrect predictions fail; correct ones pass', () => {
  const wrong = verify(run('square'), null, {}, { forwards: 5, x: 50, y: 10, heading: 0, segments: 3 });
  assert.deepEqual(statuses(wrong), Array(5).fill('FAIL'));
  const right = verify(run('square'), null, {}, { forwards: 4, x: 0, y: 0, heading: 90, segments: 4 });
  assert.deepEqual(statuses(right), Array(5).fill('PASS'));
});

test('pen-up moves are not drawn segments', () => {
  const world = verify(run('tree'), null, {}, { ...none, segments: 127 });
  assert.equal(world[0].status, 'PASS'); // depth 7: 127 branches drawn, 128 pen-up moves are not
});

test('numerical tolerance is 1e-6 in world steps', () => {
  assert.equal(verify(run('hello'), null, {}, { ...none, x: 1e-7, y: 150 })[0].status, 'PASS');
  assert.equal(verify(run('hello'), null, {}, { ...none, x: 1e-5, y: 150 })[0].status, 'FAIL');
});

test('missing evidence is never reported as PASS', () => {
  assert.deepEqual(statuses(verify({ ok: false, events: [] }, { sides: 4 }, {}, none)), Array(7).fill('UNVERIFIED'));
  const cut = { ok: true, events: recording('square').slice(0, -1) }; // no "end" event
  assert.ok(statuses(verify(cut, { sides: 4 }, {}, none)).every((s) => s === 'UNVERIFIED'));
  assert.deepEqual(statuses(verify(run('flower'), null, {}, none)), ['UNVERIFIED']);
});

test('runtime states that disagree with the recorded arguments are caught', () => {
  const tampered = run('square');
  tampered.events.find((e) => e.op === 'forward').after.x += 0.01;
  const drift = verify(tampered, { sides: 4 }, {}, none).find((c) => c.property === 'Runtime states match replay');
  assert.equal(drift.status, 'FAIL');
});

test('unfolding compact events rebuilds full states from the recorded begin state', () => {
  const { initial, steps } = unfold(recording('square'));
  assert.deepEqual(initial, DOCUMENTED_INITIAL);
  assert.equal(steps.length, 9);
  assert.deepEqual(steps[1].after.rgb, [255, 180, 80]); // colour carried into the first move
  assert.equal(steps[1].after.y, 160);
});

test('initial, step, pause, reset, replay and final visual states', () => {
  const events = recording('square'), p = new Player(events);
  assert.deepEqual(p.pose(), DOCUMENTED_INITIAL);
  p.step(); p.step();
  assert.equal(p.index, 2);
  p.advance(0, 1); // paused: no time passes, nothing changes
  assert.equal(p.index, 2);
  p.reset();
  assert.deepEqual(p.pose(), DOCUMENTED_INITIAL);
  while (!p.done) p.advance(16, 4); // replay to the end
  assert.ok(Math.hypot(p.pose().x, p.pose().y) < 1e-9 && p.pose().h === 90);
});

test('playback speed does not change what is shown at the end', () => {
  const finals = [0.25, 1, 37, 256].map((speed) => {
    const p = new Player(recording('tree'));
    while (!p.done) p.advance(16, speed);
    return p.pose();
  });
  for (const f of finals) assert.deepEqual(f, finals[0]);
  assert.deepEqual(finals[0], new Player(recording('tree')).steps.at(-1).after);
});
