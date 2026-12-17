// Playback of one recorded execution. Pure (no DOM, no clock): the caller
// supplies elapsed time. Poses come only from recorded before/after states;
// playback never computes drawing results of its own.

export const INITIAL = { x: 0, y: 0, h: 90, pen: 1, rgb: [255, 209, 102], w: 3 };

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const signedTurn = (e) => (e.op === 'left' ? e.args[0] : e.op === 'right' ? -e.args[0] : 0);

// Milliseconds one event takes at 1x speed. Presentation only.
export function duration(event) {
  const size = Math.abs(event.args?.[0] ?? 0);
  if (event.op === 'forward' || event.op === 'backward') return clamp(size * 4, 60, 700);
  if (event.op === 'left' || event.op === 'right') return clamp(size * 3, 60, 450);
  return 90;
}

export class Player {
  constructor(events) {
    this.events = events.filter((e) => e.after); // drawing operations only
    this.reset();
  }

  reset() {
    this.index = 0; // events before this index are complete
    this.progress = 0; // fraction of events[index] shown, 0..1
  }

  get done() { return this.index >= this.events.length; }
  get current() { return this.events[this.index] ?? null; }

  // Advance playback time; returns how many events completed.
  advance(ms, speed) {
    const start = this.index;
    let budget = ms * speed;
    while (!this.done && budget > 0) {
      const remaining = (1 - this.progress) * duration(this.current);
      if (budget >= remaining) {
        budget -= remaining;
        this.step();
      } else {
        this.progress += budget / duration(this.current);
        budget = 0;
      }
    }
    return this.index - start;
  }

  step() {
    if (!this.done) { this.index += 1; this.progress = 0; }
  }

  // The explorer's displayed pose, between the current event's recorded states.
  pose() {
    if (this.done) return this.events.at(-1)?.after ?? INITIAL;
    const { before: b, after: a } = this.current;
    const t = this.progress;
    return { ...b, x: b.x + (a.x - b.x) * t, y: b.y + (a.y - b.y) * t, h: b.h + signedTurn(this.current) * t };
  }
}
