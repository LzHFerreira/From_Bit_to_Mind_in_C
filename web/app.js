// Boots the studio and owns its state: examples, modes, runs and verification.
import { bindControls, startLoop } from './controls.js';
import { Editor, findParams, renderKnobs } from './editor.js';
import { showResult, showVerification } from './inspector.js';
import { explain } from './messages.js';
import { Player } from './player.js';
import { Renderer } from './render.js';
import { verify } from './verify.js';

const ui = Object.fromEntries([...document.querySelectorAll('[id]')].map((n) => [n.id.replace(/-(\w)/g, (_, c) => c.toUpperCase()), n]));
const PREDICTIONS = ['forwards', 'x', 'y', 'heading', 'segments'];
const IDLE = { ok: false, stage: 'idle', status: 'not run yet', events: [] };
const state = { config: { approved_only: true }, examples: [], example: null, draft: null, values: {}, ran: {}, result: IDLE,
  player: new Player([]), playing: false, busy: false, pending: false, selected: null, shown: '' };

const app = {
  state, ui,
  renderer: new Renderer(ui.trail, ui.live),
  editor: new Editor(ui, () => app.run()),
  canEdit: () => !state.config.approved_only && document.body.className !== 'wonder',
  source: () => (app.canEdit() ? app.editor.value : state.example.source),
  failingLine: () => explain(state.result)?.line ?? 0,
  select(seq) {
    const index = state.player.steps.findIndex((s) => s.event.seq === seq);
    if (index >= 0) state.player.seek(index);
    state.playing = false;
    state.selected = seq;
  },
  setMode(mode) {
    if (app.canEdit()) state.draft = app.editor.value; // keep edits while Wonder shows the approved source
    document.body.className = mode;
    for (const m of ['wonder', 'creator', 'engineer']) ui[`mode${m[0].toUpperCase()}${m.slice(1)}`].setAttribute('aria-pressed', m === mode);
    app.editor.set(app.canEdit() ? state.draft ?? state.example.source : state.example.source, app.canEdit());
    knobs();
    ui.editorKeys.textContent = state.config.approved_only ? 'This studio runs approved examples only: change the numbers on the canvas instead of the code.'
      : 'Ctrl+Enter runs. Tab indents; Esc then Tab leaves the editor.';
    app.renderer.resize();
    state.shown = '';
  },
  run,
};

function knobs() {
  const params = findParams(app.source());
  renderKnobs(ui.knobs, params, state.values, (name, value) => { state.values[name] = value; run(); });
  return Object.fromEntries(params.map((p) => [p.name, state.values[p.name] ?? p.fallback]));
}

function refreshVerification() {
  const read = (k) => { const v = ui[`pred${k[0].toUpperCase()}${k.slice(1)}`].value.trim(); return v === '' || Number.isNaN(+v) ? null : +v; };
  const prediction = Object.fromEntries(PREDICTIONS.map((k) => [k, read(k)]));
  const chosen = Object.entries(state.ran).map(([k, v]) => `${k} = ${v}`).join(', ');
  showVerification(verify(state.result, state.example.verify, state.ran, prediction),
    `Expectations for “${state.example.title}”${chosen ? ` with ${chosen}` : ''}, and your prediction.`);
}

function load(result, timings) {
  Object.assign(state, { result, player: new Player(result.events ?? []), selected: null, shown: '' });
  state.playing = state.player.steps.length > 0;
  app.renderer.load(state.player.steps);
  const problem = explain(result);
  ui.notice.hidden = !problem;
  ui.notice.textContent = problem?.text ?? '';
  showResult(result, timings);
  refreshVerification();
}

async function request(body) {
  try {
    const response = await fetch('/api/run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const text = await response.text(), parsed = JSON.parse(text);
    const result = response.ok ? parsed : { ok: false, stage: 'rejected', status: `http_${response.status}`, diagnostics: parsed.error, events: [] };
    return { result, bytes: text.length };
  } catch (error) {
    return { result: { ok: false, stage: 'rejected', status: 'bridge_unreachable', diagnostics: String(error), events: [] }, bytes: 0 };
  }
}

async function run() {
  if (state.busy) { state.pending = true; return; }
  state.busy = true;
  ui.run.setAttribute('aria-busy', 'true');
  ui.status.textContent = 'Compiling and running the C program…';
  state.ran = knobs();
  const body = { example: state.example.id, params: state.ran, ...(app.canEdit() ? { source: app.editor.value } : {}) };
  const started = performance.now(), { result, bytes } = await request(body), response = performance.now() - started;
  load(result, { response, bytes });
  requestAnimationFrame(() => {
    showResult(result, { response, firstFrame: performance.now() - started, bytes });
    const verb = result.stage === 'run' ? 'Ran' : 'Stopped';
    ui.status.textContent = `${verb} in ${Math.round(response)} ms · ${state.player.steps.length} drawing operations recorded`;
    state.busy = false;
    ui.run.removeAttribute('aria-busy');
    if (state.pending) { state.pending = false; run(); }
  });
}

function selectExample(id) {
  state.example = state.examples.find((e) => e.id === id) ?? state.examples[0];
  for (const b of ui.gallery.children) b.setAttribute('aria-pressed', b.value === state.example.id);
  Object.assign(state, { values: {}, ran: {}, draft: null });
  ui.about.textContent = `${state.example.description} Concepts: ${state.example.concepts.join(', ')}.`;
  ui.tries.replaceChildren(...state.example.tries.map((t) => Object.assign(document.createElement('li'), { textContent: t })));
  ui.speed.value = Math.log2(state.example.speed);
  ui.speed.oninput?.();
  app.editor.set(state.example.source, app.canEdit());
  knobs();
  load(IDLE);
  ui.status.textContent = 'Press Run to compile and execute this C program.';
}

async function start() {
  bindControls(app);
  ui.source.addEventListener('input', () => { knobs(); ui.status.textContent = 'Changed. Press Run to see what it does now.'; });
  for (const k of PREDICTIONS) ui[`pred${k[0].toUpperCase()}${k.slice(1)}`].oninput = refreshVerification;
  ui.modeWonder.onclick = () => app.setMode('wonder');
  ui.modeCreator.onclick = () => app.setMode('creator');
  ui.modeEngineer.onclick = () => app.setMode('engineer');
  window.onresize = () => { app.renderer.resize(); state.shown = ''; };
  [state.config, state.examples] = await Promise.all(['/api/config', '/api/examples'].map(async (u) => (await fetch(u)).json()));
  ui.gallery.replaceChildren(...state.examples.map((e) => Object.assign(document.createElement('button'), { value: e.id, textContent: e.title, onclick: () => selectExample(e.id) })));
  const params = new URLSearchParams(location.search); // ?example=square&mode=engineer&run=1 for scripted checks
  selectExample(params.get('example') ?? 'square');
  app.setMode(['creator', 'engineer'].includes(params.get('mode')) ? params.get('mode') : 'wonder');
  startLoop(app);
  if (params.get('run')) run();
}

start();
