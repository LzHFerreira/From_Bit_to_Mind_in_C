// Engineer-mode views of one recorded execution, and plain-language captions.

const $ = (id) => document.getElementById(id);
const fmt = (v) => (typeof v === 'number' ? String(Math.round(v * 1000) / 1000) : Array.isArray(v) ? `(${v.join(', ')})` : String(v));
const ms = (v) => (v == null ? null : `${Math.round(v)} ms`);
const LABELS = { x: 'x', y: 'y', h: 'heading °', pen: 'pen down', rgb: 'colour', w: 'width' };

function el(tag, text, cls) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

const WORDS = {
  forward: (a) => `Walking forward ${fmt(a[0])} steps`,
  backward: (a) => `Walking backward ${fmt(a[0])} steps`,
  left: (a) => `Turning left ${fmt(a[0])}°`,
  right: (a) => `Turning right ${fmt(a[0])}°`,
  pen_up: () => 'Lifting the pen to move without drawing',
  pen_down: () => 'Putting the pen down to draw',
  set_color: () => 'Choosing a new colour',
  set_pen_width: (a) => `Making the line ${fmt(a[0])} wide`,
};

export const describe = (e) => WORDS[e.op]?.(e.args) ?? e.op;

export function call(e) {
  if (e.op === 'param') return `param ${e.name} = ${e.value} (${e.origin})`;
  if (e.op === 'error') return `error ${e.code} during ${e.during}`;
  if (e.op === 'begin') return `begin ${e.schema}`;
  if (e.op === 'end') return `end (${e.ops} operations)`;
  return `${e.op}(${(e.args ?? []).map(fmt).join(', ')})`;
}

export function showResult(r, t = {}) {
  const rows = [['Status', r.status], ['Stage', r.stage], ['Compiler', r.compiler], ['Compile (bridge)', ms(r.compile_ms)],
    ['Native run (bridge)', ms(r.run_ms)], ['Run → response (browser)', ms(t.response)], ['Run → first frame (browser)', ms(t.firstFrame)],
    ['Recorded events', r.events && `${r.events.length} · ${r.events_bytes ?? 0} bytes`], ['Response size', t.bytes && `${t.bytes} bytes`],
    ['Exit code', r.exit_code], ['Invalid event data', r.event_problem]];
  $('facts').replaceChildren(...rows.filter(([, v]) => v != null && v !== '').flatMap(([k, v]) => [el('dt', k), el('dd', String(v))]));
  $('diagnostics').textContent = [r.diagnostics, r.output].filter(Boolean).join('\n').trim() || '(no compiler or program output)';
  $('diagnostics-box').open = !r.ok && r.stage !== 'idle';
}

function stateRows(e) {
  const keys = e.after ? Object.keys(e.after) : [];
  return keys.map((key) => {
    const tr = el('tr', '');
    tr.append(el('th', LABELS[key]), el('td', fmt(e.before[key])), el('td', '→'), el('td', fmt(e.after[key])));
    return tr;
  });
}

// events: all recorded events; selected: the one to inspect; onSelect(seq) when chosen.
export function showEvent(events, selected, pose, interpolated, onSelect) {
  $('current-title').textContent = selected ? `#${selected.seq}  ${call(selected)}${selected.line ? `  · source line ${selected.line}` : ''}` : 'No events recorded';
  $('current').replaceChildren($('current').caption ?? '', ...(selected ? stateRows(selected) : []));
  $('pose').textContent = `Explorer drawn at (${fmt(pose.x)}, ${fmt(pose.y)}), heading ${fmt(pose.h)}° — ${interpolated ? 'derived: interpolated between two recorded states, not executed by C' : 'recorded state'}.`;
  const at = Math.max(0, events.indexOf(selected)), from = Math.max(0, at - 40);
  $('events').replaceChildren(...events.slice(from, at + 41).map((e) => {
    const li = el('li', ''), button = el('button', `#${String(e.seq).padEnd(5)} ${(e.line ? `L${e.line}` : '').padEnd(5)} ${call(e)}`);
    button.onclick = () => onSelect(e.seq);
    if (e === selected) button.setAttribute('aria-current', 'true');
    li.append(button);
    return li;
  }));
  $('events').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
}

const MARK = { PASS: '✓ PASS', FAIL: '✕ FAIL', UNVERIFIED: '? UNVERIFIED' };

export function showVerification(rows, label) {
  $('verify-label').textContent = label;
  const head = el('tr', '');
  head.append(...['Result', 'Property', 'Expected', 'Observed (derived)', 'Tolerance', 'Evidence'].map((h) => el('th', h)));
  $('verify').replaceChildren($('verify').caption ?? '', head, ...rows.map((c) => {
    const tr = el('tr', '');
    tr.append(el('td', MARK[c.status], `badge ${c.status.toLowerCase()}`), el('td', c.property), el('td', c.expected),
      el('td', c.observed), el('td', c.tolerance), el('td', c.evidence));
    return tr;
  }));
}
