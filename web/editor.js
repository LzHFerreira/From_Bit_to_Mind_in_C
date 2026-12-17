// The source editor (textarea over a highlighted <pre>, with line numbers) and
// the parameter knobs declared in the source with param("name", default, min, max).

const TOKENS = new RegExp([
  String.raw`(\/\*[\s\S]*?\*\/|\/\/[^\n]*)`, // 1 comment
  String.raw`("(?:\\.|[^"\\\n])*")`, // 2 string
  String.raw`(^[ \t]*#[^\n]*)`, // 3 preprocessor
  String.raw`\b(int|double|float|char|void|long|short|unsigned|const|static|struct|return|for|while|do|if|else|break|continue|switch|case|sizeof)\b`, // 4
  String.raw`\b(forward|backward|left|right|pen_up|pen_down|set_color|set_pen_width|param)\b`, // 5 drawing API
  String.raw`\b(\d+(?:\.\d+)?)\b`, // 6 number
].join('|'), 'gm');
const CLASSES = [null, 'c', 's', 'p', 'k', 'f', 'n'];
const escape = (t) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

export function highlight(code) {
  let html = '', last = 0;
  for (const m of code.matchAll(TOKENS)) {
    const group = m.findIndex((g, i) => i > 0 && g !== undefined);
    html += escape(code.slice(last, m.index)) + `<span class="${CLASSES[group]}">${escape(m[0])}</span>`;
    last = m.index + m[0].length;
  }
  return html + escape(code.slice(last)) + '\n';
}

const PARAM = /\bparam\(\s*"([a-z][a-z0-9_]{0,31})"\s*,\s*(-?\d+)\s*,\s*(-?\d+)\s*,\s*(-?\d+)\s*\)/g;

// Knobs for literal param(...) calls; the C runtime still validates every value.
export function findParams(source) {
  const seen = new Map();
  for (const [, name, fallback, min, max] of source.matchAll(PARAM)) {
    if (!seen.has(name) && seen.size < 8) seen.set(name, { name, fallback: +fallback, min: +min, max: +max });
  }
  return [...seen.values()].filter((p) => p.min <= p.fallback && p.fallback <= p.max);
}

export function renderKnobs(form, params, values, onChange) {
  form.replaceChildren(...params.map((p) => {
    const label = document.createElement('label');
    const input = Object.assign(document.createElement('input'), { type: 'range', min: p.min, max: p.max, value: values[p.name] ?? p.fallback, name: p.name });
    const out = Object.assign(document.createElement('output'), { value: input.value });
    input.oninput = () => { out.value = input.value; };
    input.onchange = () => onChange(p.name, Number(input.value));
    label.append(p.name.replace(/_/g, ' '), input, out);
    return label;
  }));
  form.hidden = params.length === 0;
}

export class Editor {
  constructor(ui, onRun) {
    Object.assign(this, { ui, active: 0, failing: 0 });
    ui.source.addEventListener('input', () => this.paint());
    ui.source.addEventListener('scroll', () => this.sync());
    ui.source.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); onRun(); }
      if (e.key === 'Escape') this.escaped = true;
      else if (e.key === 'Tab' && !this.escaped) {
        e.preventDefault();
        ui.source.setRangeText('    ', ui.source.selectionStart, ui.source.selectionEnd, 'end');
        this.paint();
      } else this.escaped = false;
    });
  }

  get value() { return this.ui.source.value; }

  set(text, editable) {
    this.ui.source.value = text;
    this.ui.source.readOnly = !editable;
    this.paint();
  }

  mark(active, failing) {
    if (active === this.active && failing === this.failing) return;
    Object.assign(this, { active, failing });
    this.paintGutter();
  }

  paint() {
    this.ui.highlight.innerHTML = highlight(this.ui.source.value);
    this.paintGutter();
  }

  paintGutter() {
    const count = this.ui.source.value.split('\n').length;
    this.ui.gutter.replaceChildren(...Array.from({ length: count }, (_, i) => {
      const d = document.createElement('div');
      d.textContent = i + 1;
      d.className = i + 1 === this.failing ? 'fail' : i + 1 === this.active ? 'now' : '';
      return d;
    }));
    this.sync();
  }

  sync() {
    const { source, highlight: pre, gutter } = this.ui;
    pre.scrollTop = gutter.scrollTop = source.scrollTop;
    pre.scrollLeft = source.scrollLeft;
  }
}
