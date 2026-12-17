// Independent verification, kept apart from rendering. Expectations come from
// the experiment's definition or the user's prediction, fixed before the run.
// Observations are re-derived here from recorded operation *arguments* with the
// documented conventions (start 0,0 facing 90°, pen down), not with the C code.
// The runtime's reported states are then checked against this replay.

export const TOLERANCE = 1e-6;

const fmt = (v) => (Number.isFinite(v) ? String(Math.round(v * 1e6) / 1e6) : String(v));
const angleGap = (a, b) => { const d = (((a - b) % 360) + 360) % 360; return Math.min(d, 360 - d); };
const seqs = (list) => (list.length ? list.slice(0, 6).map((e) => `#${e.seq}`).join(' ') + (list.length > 6 ? ' …' : '') : 'none');

function check(property, expected, observed, pass, evidence, tolerance = '—') {
  return { property, expected: String(expected), observed: String(observed), tolerance, evidence, status: pass ? 'PASS' : 'FAIL' };
}

export function replay(events) {
  let x = 0, y = 0, h = 90, pen = 1, drift = 0;
  const moves = [], turns = [], segments = [];
  for (const e of events) {
    const a = e.args?.[0];
    if (e.op === 'forward' || e.op === 'backward') {
      const d = e.op === 'forward' ? a : -a, r = (h * Math.PI) / 180;
      x += d * Math.cos(r); y += d * Math.sin(r);
      moves.push({ e, length: Math.abs(d) });
      if (pen && d !== 0) segments.push(e);
      drift = Math.max(drift, Math.hypot(e.after.x - x, e.after.y - y) / Math.max(1, Math.abs(x), Math.abs(y)));
    } else if (e.op === 'left' || e.op === 'right') {
      h += e.op === 'left' ? a : -a;
      turns.push({ e, angle: e.op === 'left' ? a : -a });
      drift = Math.max(drift, angleGap(e.after.h, h));
    } else if (e.op === 'pen_up' || e.op === 'pen_down') pen = e.op === 'pen_down' ? 1 : 0;
  }
  return { x, y, h, moves, turns, segments, drift, forwards: moves.filter((m) => m.e.op === 'forward') };
}

export function polygonChecks(events, n) {
  const g = replay(events), turn = 360 / n, lengths = g.moves.map((m) => m.length);
  const spread = lengths.length ? Math.max(...lengths) - Math.min(...lengths) : NaN;
  const net = g.turns.reduce((s, t) => s + t.angle, 0), all = (l) => seqs(l.map((m) => m.e));
  return [
    check('Forward moves', n, g.forwards.length, g.forwards.length === n, all(g.forwards)),
    check('Turns', n, g.turns.length, g.turns.length === n, all(g.turns)),
    check('Each turn', `${fmt(turn)}°`, [...new Set(g.turns.map((t) => `${fmt(Math.abs(t.angle))}°`))].join(', ') || 'none',
      g.turns.length > 0 && g.turns.every((t) => Math.abs(Math.abs(t.angle) - turn) <= TOLERANCE), all(g.turns), `${TOLERANCE}°`),
    check('Equal sides', 'spread 0', `spread ${fmt(spread)}`, spread <= TOLERANCE, all(g.moves), `${TOLERANCE}`),
    check('Back at start', '(0, 0)', `(${fmt(g.x)}, ${fmt(g.y)})`, Math.hypot(g.x, g.y) <= TOLERANCE, 'replay of all moves', `${TOLERANCE}`),
    check('Facing as at start', 'net turn ≡ 0° (mod 360)', `${fmt(net)}°`, angleGap(net, 0) <= TOLERANCE, all(g.turns), `${TOLERANCE}°`),
    runtimeCheck(events, g),
  ];
}

function runtimeCheck(events, g) {
  return check('Runtime states match replay', 'drift 0', `drift ${g.drift.toExponential(1)}`, g.drift <= TOLERANCE,
    `${events.filter((e) => e.after).length} recorded after-states`, `${TOLERANCE} (relative)`);
}

// prediction: { forwards, x, y, heading, segments }, each a number or null.
export function predictionChecks(events, p) {
  const g = replay(events), out = [], last = seqs(g.moves.slice(-1).map((m) => m.e));
  if (p.forwards != null) out.push(check('Forward moves (your prediction)', p.forwards, g.forwards.length, g.forwards.length === p.forwards, seqs(g.forwards.map((m) => m.e))));
  if (p.x != null) out.push(check('Final x (your prediction)', p.x, fmt(g.x), Math.abs(g.x - p.x) <= TOLERANCE, last, `${TOLERANCE}`));
  if (p.y != null) out.push(check('Final y (your prediction)', p.y, fmt(g.y), Math.abs(g.y - p.y) <= TOLERANCE, last, `${TOLERANCE}`));
  if (p.heading != null) out.push(check('Final heading (your prediction)', `${p.heading}°`, `${fmt(((g.h % 360) + 360) % 360)}°`, angleGap(g.h, p.heading) <= TOLERANCE, seqs(g.turns.map((t) => t.e).slice(-1)), `${TOLERANCE}°`));
  if (p.segments != null) out.push(check('Drawn segments (your prediction)', p.segments, g.segments.length, g.segments.length === p.segments, seqs(g.segments)));
  return out;
}

// spec: catalog "verify" entry ({sides} or {sides_param}); params: values chosen before running.
export function verify(result, spec, params, prediction) {
  const events = result?.events ?? [];
  const sides = spec?.sides ?? params?.[spec?.sides_param];
  const checks = [...(sides ? polygonChecks(events, sides) : []), ...predictionChecks(events, prediction)];
  if (!checks.length) return [{ property: 'Expectation', expected: 'none defined yet', observed: '—', tolerance: '—', evidence: 'add a prediction', status: 'UNVERIFIED' }];
  const complete = result?.ok === true && events.at(-1)?.op === 'end';
  return complete ? checks : checks.map((c) => ({ ...c, observed: 'unknown: no completed recording', evidence: 'none', status: 'UNVERIFIED' }));
}
