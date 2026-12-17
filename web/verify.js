// Independent verification. Expected values come from each experiment's own
// definition (a regular polygon); observed values are re-derived here from the
// recorded operation arguments using the documented conventions (start at 0,0
// facing 90 degrees). The engine's reported states are checked, not trusted.

export const TOLERANCE = 1e-6;
export const EXPERIMENTS = { square: 4, triangle: 3 }; // example id -> sides

const fmt = (v) => (Number.isFinite(v) ? String(Math.round(v * 1e6) / 1e6) : String(v));
const angleGap = (a, b) => { const d = (((a - b) % 360) + 360) % 360; return Math.min(d, 360 - d); };
const check = (name, expected, observed, pass) => ({ name, expected: String(expected), observed: String(observed), status: pass ? 'PASS' : 'FAIL' });

export function replay(events) {
  let x = 0, y = 0, h = 90, drift = 0;
  const sides = [], turns = [];
  for (const e of events) {
    const a = e.args?.[0];
    if (e.op === 'forward' || e.op === 'backward') {
      const d = e.op === 'forward' ? a : -a, r = (h * Math.PI) / 180;
      x += d * Math.cos(r); y += d * Math.sin(r); sides.push(Math.abs(d));
    } else if (e.op === 'left' || e.op === 'right') {
      const t = e.op === 'left' ? a : -a; h += t; turns.push(t);
    }
    if (e.after) {
      const scale = Math.max(1, Math.abs(x), Math.abs(y));
      drift = Math.max(drift, Math.hypot(e.after.x - x, e.after.y - y) / scale, angleGap(e.after.h, h));
    }
  }
  return { x, y, h, sides, turns, drift, forwards: events.filter((e) => e.op === 'forward').length };
}

export function polygonChecks(events, n) {
  const g = replay(events), turn = 360 / n;
  const spread = g.sides.length ? Math.max(...g.sides) - Math.min(...g.sides) : NaN;
  const net = g.turns.reduce((s, t) => s + t, 0);
  return [
    check('Forward moves', n, g.forwards, g.forwards === n),
    check('Turns', n, g.turns.length, g.turns.length === n),
    check('Each turn', `${fmt(turn)}°`, [...new Set(g.turns.map((t) => fmt(Math.abs(t)) + '°'))].join(', ') || 'none',
      g.turns.length > 0 && g.turns.every((t) => Math.abs(Math.abs(t) - turn) <= TOLERANCE)),
    check('Equal sides', 'spread 0', `spread ${fmt(spread)}`, spread <= TOLERANCE),
    check('Back at start', '(0, 0)', `(${fmt(g.x)}, ${fmt(g.y)})`, Math.hypot(g.x, g.y) <= TOLERANCE),
    check('Facing as at start', 'net turn ≡ 0° (mod 360)', `${fmt(net)}°`, angleGap(net, 0) <= TOLERANCE),
    check('Engine states match replay', `drift ≤ ${TOLERANCE}`, `drift ${g.drift.toExponential(1)}`, g.drift <= TOLERANCE),
  ];
}

// prediction: { x, y, forwards }, each a number or null when not predicted.
export function predictionChecks(events, p) {
  const g = replay(events), out = [];
  if (p.x != null && p.y != null) {
    out.push(check('Your final position', `(${p.x}, ${p.y})`, `(${fmt(g.x)}, ${fmt(g.y)})`,
      Math.hypot(g.x - p.x, g.y - p.y) <= TOLERANCE));
  }
  if (p.forwards != null) out.push(check('Your forward count', p.forwards, g.forwards, g.forwards === p.forwards));
  return out;
}

export function verify(result, experiment, prediction) {
  const events = result?.events ?? [];
  const checks = [...(EXPERIMENTS[experiment] ? polygonChecks(events, EXPERIMENTS[experiment]) : []),
    ...predictionChecks(events, prediction)];
  if (!checks.length) return [{ name: 'Expectation', expected: 'none defined', observed: '—', status: 'UNVERIFIED' }];
  const complete = result?.ok === true && events.at(-1)?.op === 'end';
  return complete ? checks : checks.map((c) => ({ ...c, observed: 'no completed recording', status: 'UNVERIFIED' }));
}
