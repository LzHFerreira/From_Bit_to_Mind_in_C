// Playback of one recorded execution. Pure (no DOM, no clock): the caller
// supplies elapsed time. Events record only the fields an operation changed;
// full states are rebuilt here by applying each recorded "after" to the state
// recorded in "begin". Interpolated poses are presentation, never evidence.

export const DOCUMENTED_INITIAL = { x: 0, y: 0, h: 90, pen: 1, rgb: [255, 209, 102], w: 3 };

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const signedTurn = (e) => (e.op === 'left' ? e.args[0] : e.op === 'right' ? -e.args[0] : 0);

// Milliseconds one operation takes at 1x speed. Presentation only.
export function duration(event) {
  const size = Math.abs(event.args?.[0] ?? 0);
  if (event.op === 'forward' || event.op === 'backward') return clamp(size * 4, 60, 700);
  if (event.op === 'left' || event.op === 'right') return clamp(size * 3, 60, 450);
  return 90;
}

// [{event, before, after}] for every drawing operation, with full states.
export function unfold(events) {
  let state = events[0]?.op === 'begin' ? events[0].state : DOCUMENTED_INITIAL;
  const steps = [];
  for (const event of events) {
    if (!event.after) continue;
    const before = { ...state, ...event.before };
    state = { ...state, ...event.after };
    steps.push({ event, before, after: state });
  }
  return { initial: events[0]?.op === 'begin' ? events[0].state : DOCUMENTED_INITIAL, steps };
}

export class Player {
  constructor(events) {
    Object.assign(this, unfold(events));
    this.reset();
  }

  reset() {
    this.index = 0; // steps before this index are complete
    this.progress = 0; // fraction of steps[index] shown, 0..1
  }

  get done() { return this.index >= this.steps.length; }
  get current() { return this.steps[this.index] ?? null; }

  // Advance playback time; returns how many operations completed.
  advance(ms, speed) {
    const start = this.index;
    let budget = ms * speed;
    while (!this.done && budget > 0) {
      const remaining = (1 - this.progress) * duration(this.current.event);
      if (budget >= remaining) {
        budget -= remaining;
        this.step();
      } else {
        this.progress += budget / duration(this.current.event);
        budget = 0;
      }
    }
    return this.index - start;
  }

  step() {
    if (!this.done) { this.index += 1; this.progress = 0; }
  }

  seek(index) {
    this.index = clamp(index, 0, this.steps.length);
    this.progress = 0;
  }

  // The explorer's displayed pose: recorded at progress 0 and 1, interpolated between.
  pose() {
    if (this.done) return this.steps.at(-1)?.after ?? this.initial;
    const { before: b, after: a, event } = this.current;
    const t = this.progress;
    return { ...b, x: b.x + (a.x - b.x) * t, y: b.y + (a.y - b.y) * t, h: b.h + signedTurn(event) * t };
  }
}
