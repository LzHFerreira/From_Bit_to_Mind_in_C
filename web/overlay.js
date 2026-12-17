// SVG annotation of one recorded operation, drawn over the canvas in Engineer
// mode: recorded start and end points, heading, and the turn angle.
// Labels state what is recorded; nothing here is computed as evidence.

const NS = 'http://www.w3.org/2000/svg';
const fmt = (v) => String(Math.round(v * 100) / 100);

function node(tag, attrs, text) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (text) el.textContent = text;
  return el;
}

function arrow(renderer, s, length, cls) {
  const [x, y] = renderer.css(s.x, s.y), r = (s.h * Math.PI) / 180;
  return node('line', { x1: x, y1: y, x2: x + length * Math.cos(r), y2: y - length * Math.sin(r), class: cls, 'marker-end': 'url(#tip)' });
}

function turnArc(renderer, step) {
  const [x, y] = renderer.css(step.before.x, step.before.y), R = 46;
  const a0 = (-step.before.h * Math.PI) / 180, a1 = (-step.after.h * Math.PI) / 180;
  const sweep = step.event.op === 'right' ? 1 : 0, large = step.event.args[0] % 360 > 180 ? 1 : 0;
  const d = `M ${x + R * Math.cos(a0)} ${y + R * Math.sin(a0)} A ${R} ${R} 0 ${large} ${sweep} ${x + R * Math.cos(a1)} ${y + R * Math.sin(a1)}`;
  return [node('path', { d, class: 'arc' }), node('text', { x: x + R + 8, y: y - 8 }, `${step.event.op} ${fmt(step.event.args[0])}° · ${fmt(step.before.h)}° → ${fmt(step.after.h)}°`)];
}

function moveMarks(renderer, step) {
  const [x0, y0] = renderer.css(step.before.x, step.before.y), [x1, y1] = renderer.css(step.after.x, step.after.y);
  return [
    node('line', { x1: x0, y1: y0, x2: x1, y2: y1, class: 'path' }),
    node('circle', { cx: x0, cy: y0, r: 4, class: 'from' }),
    node('circle', { cx: x1, cy: y1, r: 5, class: 'to' }),
    node('text', { x: x0 + 8, y: y0 + 16 }, `before (${fmt(step.before.x)}, ${fmt(step.before.y)})`),
    node('text', { x: x1 + 8, y: y1 - 8 }, `after (${fmt(step.after.x)}, ${fmt(step.after.y)})`),
  ];
}

export function drawOverlay(svg, renderer, step) {
  const defs = node('defs', {});
  defs.append(node('marker', { id: 'tip', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' }));
  defs.firstChild.append(node('path', { d: 'M 0 0 L 10 5 L 0 10 z', class: 'tip' }));
  const marks = !step ? [] : step.event.op === 'left' || step.event.op === 'right'
    ? [...turnArc(renderer, step), arrow(renderer, step.before, 36, 'heading old'), arrow(renderer, step.after, 36, 'heading')]
    : step.event.op === 'forward' || step.event.op === 'backward' ? [...moveMarks(renderer, step), arrow(renderer, step.after, 30, 'heading')] : [];
  svg.replaceChildren(defs, ...marks);
}
