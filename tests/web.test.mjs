// Tests for web/verify.js and web/player.js against real recordings written by
// `ctest --test-dir build` (build/example_*.jsonl).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Player } from '../web/player.js';
import { verify } from '../web/verify.js';

const recording = (name) => readFileSync(new URL(`../build/example_${name}.jsonl`, import.meta.url), 'utf8')
  .trim().split('\n').map((line) => JSON.parse(line));
const run = (name) => ({ ok: true, events: recording(name) });
const none = { x: null, y: null, forwards: null };
const statuses = (checks) => checks.map((c) => c.status);

test('square and triangle recordings pass their independent expectations', () => {
  for (const name of ['square', 'triangle']) {
    const checks = verify(run(name), name, none);
    assert.equal(checks.length, 7);
    assert.deepEqual(new Set(statuses(checks)), new Set(['PASS']), name);
  }
});

test('a square judged as a triangle fails', () => {
  assert.ok(statuses(verify(run('square'), 'triangle', none)).includes('FAIL'));
});

test('a deliberately incorrect prediction fails; a correct one passes', () => {
  const wrong = verify(run('square'), 'hello', { x: 50, y: 0, forwards: 5 });
  assert.deepEqual(statuses(wrong), ['FAIL', 'FAIL']);
  const right = verify(run('square'), 'hello', { x: 0, y: 0, forwards: 4 });
  assert.deepEqual(statuses(right), ['PASS', 'PASS']);
});

test('numerical tolerance is 1e-6 in world steps', () => {
  const hello = run('hello'); // ends at (0, 150)
  assert.equal(verify(hello, 'hello', { x: 1e-7, y: 150, forwards: null })[0].status, 'PASS');
  assert.equal(verify(hello, 'hello', { x: 1e-5, y: 150, forwards: null })[0].status, 'FAIL');
});

test('missing evidence is never reported as PASS', () => {
  assert.deepEqual(statuses(verify({ ok: false, events: [] }, 'square', none)), Array(7).fill('UNVERIFIED'));
  const cut = { ok: true, events: recording('square').slice(0, -1) }; // no "end" event
  assert.ok(statuses(verify(cut, 'square', none)).every((s) => s === 'UNVERIFIED'));
  assert.deepEqual(statuses(verify(run('flower'), 'flower', none)), ['UNVERIFIED']);
});

test('engine states that disagree with the recorded arguments are caught', () => {
  const tampered = run('square');
  tampered.events[3].after.x += 0.01;
  const drift = verify(tampered, 'square', none).find((c) => c.name === 'Engine states match replay');
  assert.equal(drift.status, 'FAIL');
});

test('playback speed does not change what is shown at the end', () => {
  const finals = [0.25, 1, 37, 256].map((speed) => {
    const p = new Player(recording('tree'));
    const seen = [];
    while (!p.done) { p.advance(16, speed); seen.push(p.index); }
    return { pose: p.pose(), ordered: seen.every((v, i) => i === 0 || v >= seen[i - 1]) };
  });
  for (const f of finals) assert.deepEqual(f, finals[0]);
  assert.deepEqual(finals[0].pose, recording('tree').at(-2).after);
});

test('step and reset walk the recording one event at a time', () => {
  const events = recording('square');
  const p = new Player(events);
  assert.deepEqual(p.pose(), events[0].before);
  p.step(); p.step();
  assert.equal(p.index, 2);
  assert.deepEqual(p.pose(), events[2].before);
  p.reset();
  assert.equal(p.index, 0);
});
