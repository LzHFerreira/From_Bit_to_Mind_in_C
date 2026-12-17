// Engineer-mode views of one recorded execution, and plain-language captions.

const $ = (id) => document.getElementById(id);
const fmt = (v) => (typeof v === 'number' ? String(Math.round(v * 1000) / 1000) : Array.isArray(v) ? `(${v.join(', ')})` : String(v));
const ms = (v) => (v == null ? null : `${Math.round(v)} ms`);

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
export const call = (e) => `${e.op}(${(e.args ?? []).map(fmt).join(', ')})`;

export function showResult(r) {
  const rows = [['Status', r.status], ['Stage', r.stage], ['Compiler', r.compiler], ['Compile', ms(r.compile_ms)],
    ['Native run', ms(r.run_ms)], ['Run → first frame', ms(r.latency_ms)], ['Exit code', r.exit_code],
    ['Recorded events', r.events?.length]];
  $('facts').replaceChildren(...rows.filter(([, v]) => v != null).flatMap(([k, v]) => [el('dt', k), el('dd', String(v))]));
  $('diagnostics').textContent = [r.diagnostics, r.output].filter(Boolean).join('\n').trim() || '(no compiler or program output)';
}

export function showEvent(player) {
  const events = player.events, e = player.current ?? events.at(-1);
  $('current-title').textContent = e ? `#${e.seq}  ${call(e)}  · line ${e.line}` : 'No drawing operations recorded';
  const rows = e ? [['x', 'x'], ['y', 'y'], ['heading', 'h'], ['pen down', 'pen'], ['colour', 'rgb'], ['width', 'w']] : [];
  $('current').replaceChildren(...rows.map(([label, key]) => {
    const tr = el('tr', '', fmt(e.before[key]) === fmt(e.after[key]) ? '' : 'changed');
    tr.append(el('th', label), el('td', fmt(e.before[key])), el('td', '→'), el('td', fmt(e.after[key])));
    return tr;
  }));
  const from = Math.max(0, player.index - 40);
  $('events').replaceChildren(...events.slice(from, player.index + 40).map((ev, i) => {
    const li = el('li', `#${ev.seq}  L${ev.line}  ${call(ev)}`, from + i === player.index ? 'now' : from + i < player.index ? 'past' : '');
    return li;
  }));
  $('events').querySelector('.now')?.scrollIntoView({ block: 'nearest' });
}

export function showVerification(rows, label) {
  $('verify-label').textContent = label;
  $('verify').replaceChildren(...rows.map((c) => {
    const tr = el('tr', '');
    tr.append(el('td', c.status, `badge ${c.status.toLowerCase()}`), el('th', c.name), el('td', c.expected), el('td', c.observed));
    return tr;
  }));
}
