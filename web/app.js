// Wires the page: examples, Run, playback controls, modes and verification.
import { Player } from './player.js';
import { Renderer } from './render.js';
import { describe, showEvent, showResult, showVerification } from './inspector.js';
import { verify } from './verify.js';
import { explain } from './messages.js';

const $ = (id) => document.getElementById(id);
const ui = Object.fromEntries([...document.querySelectorAll('[id]')].map((n) => [n.id.replace(/-(\w)/g, (_, c) => c.toUpperCase()), n]));
const renderer = new Renderer(ui.trail, ui.live);
const state = { examples: [], example: null, result: null, player: new Player([]), playing: false, busy: false, shown: -1, last: 0 };

function speed() { return 2 ** Number(ui.speed.value); }

function paintGutter(active, failing) {
  const count = ui.source.value.split('\n').length;
  ui.gutter.replaceChildren(...Array.from({ length: count }, (_, i) => {
    const d = document.createElement('div');
    d.textContent = i + 1;
    d.className = i + 1 === failing ? 'fail' : i + 1 === active ? 'now' : '';
    return d;
  }));
  ui.gutter.scrollTop = ui.source.scrollTop;
}

function selectExample(id) {
  state.example = state.examples.find((e) => e.id === id) ?? state.examples[0];
  ui.source.value = state.example.source;
  ui.speed.value = Math.log2(state.example.speed);
  ui.speedOut.value = `${speed()}×`;
  ui.tries.replaceChildren(...state.example.tries.map((t) => Object.assign(document.createElement('li'), { textContent: t })));
  load({ ok: false, stage: 'idle', status: 'not run yet', events: [] });
  ui.status.textContent = 'Press Run to compile and execute this C program.';
}

function refreshVerification() {
  const num = (v) => (v.trim() === '' || Number.isNaN(Number(v)) ? null : Number(v));
  const prediction = { x: num(ui.predX.value), y: num(ui.predY.value), forwards: num(ui.predForwards.value) };
  showVerification(verify(state.result, state.example.id, prediction), `Expectations for “${state.example.title}” and your prediction`);
}

function load(result) {
  state.result = result;
  state.player = new Player(result.events ?? []);
  state.shown = -1;
  renderer.load(state.player.events);
  state.playing = state.player.events.length > 0;
  const problem = explain(result);
  ui.notice.hidden = !problem;
  ui.notice.textContent = problem?.text ?? '';
  paintGutter(0, problem?.line);
  showResult(result);
  refreshVerification();
}

async function request(source) {
  try {
    const response = await fetch('/api/run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ source }) });
    const body = await response.json();
    return response.ok ? body : { ok: false, stage: 'rejected', status: `http_${response.status}`, diagnostics: body.error, events: [] };
  } catch (error) {
    return { ok: false, stage: 'rejected', status: 'bridge_unreachable', diagnostics: String(error), events: [] };
  }
}

async function run() {
  if (state.busy) return;
  state.busy = ui.run.disabled = true;
  ui.status.textContent = 'Compiling and running…';
  const started = performance.now();
  const result = await request(ui.source.value);
  load(result);
  requestAnimationFrame(() => {
    result.latency_ms = performance.now() - started;
    showResult(result);
    const verb = result.stage === 'run' ? 'Ran' : 'Stopped';
    ui.status.textContent = `${verb} in ${Math.round(result.latency_ms)} ms · ${state.player.events.length} drawing operations recorded`;
    state.busy = ui.run.disabled = false;
  });
}

function frame(now) {
  const { player } = state;
  if (state.playing) player.advance(Math.min(100, now - state.last), speed());
  state.last = now;
  if (player.done) state.playing = false;
  renderer.frame(player);
  ui.pause.textContent = state.playing ? 'Pause' : 'Resume';
  ui.pause.disabled = player.done;
  if (state.shown !== player.index) {
    state.shown = player.index;
    const e = player.current;
    ui.caption.textContent = e ? describe(e) : player.events.length ? `Finished: ${player.events.length} instructions followed.` : '';
    paintGutter(e?.line, explain(state.result)?.line);
    if (document.body.classList.contains('engineer')) showEvent(player);
  }
  requestAnimationFrame(frame);
}

function setMode(mode) {
  document.body.className = mode;
  ui.modeWonder.setAttribute('aria-pressed', mode === 'wonder');
  ui.modeEngineer.setAttribute('aria-pressed', mode === 'engineer');
  renderer.resize();
  state.shown = -1;
}

function bind() {
  ui.run.onclick = run;
  ui.pause.onclick = () => { state.playing = !state.playing && !state.player.done; };
  ui.step.onclick = () => { state.playing = false; state.player.step(); };
  ui.reset.onclick = () => { state.playing = false; state.player.reset(); };
  ui.speed.oninput = () => { ui.speedOut.value = `${speed()}×`; };
  ui.example.onchange = () => selectExample(ui.example.value);
  ui.modeWonder.onclick = () => setMode('wonder');
  ui.modeEngineer.onclick = () => setMode('engineer');
  ui.source.oninput = () => { paintGutter(); ui.status.textContent = 'Changed. Press Run to see what it does now.'; };
  ui.source.onscroll = () => { ui.gutter.scrollTop = ui.source.scrollTop; };
  ui.source.onkeydown = (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); }
    if (e.key === 'Tab') { e.preventDefault(); ui.source.setRangeText('    ', ui.source.selectionStart, ui.source.selectionEnd, 'end'); }
  };
  for (const input of [ui.predX, ui.predY, ui.predForwards]) input.oninput = refreshVerification;
  window.onresize = () => renderer.resize();
}

async function start() {
  bind();
  state.examples = await (await fetch('/api/examples')).json();
  ui.example.replaceChildren(...state.examples.map((e) => new Option(e.title, e.id)));
  const params = new URLSearchParams(location.search); // ?example=square&mode=engineer&run=1 for scripted checks
  ui.example.value = params.get('example') ?? 'square';
  selectExample(ui.example.value);
  setMode(params.get('mode') === 'engineer' ? 'engineer' : 'wonder');
  requestAnimationFrame(frame);
  if (params.get('run')) run();
}

start();
