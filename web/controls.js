// Playback loop, playback buttons and the keyboard model.
import { describe, showEvent } from './inspector.js';
import { drawOverlay } from './overlay.js';

const speed = (ui) => 2 ** Number(ui.speed.value);
const typing = (t) => t.matches?.('textarea, input, select');

function playLabel(state) {
  const p = state.player;
  if (state.playing) return 'Pause';
  return p.index === 0 && p.progress === 0 ? 'Play' : p.done ? 'Play' : 'Resume';
}

function caption(app) {
  const { player, result } = app.state, step = player.current;
  if (step) return describe(step.event);
  if (!player.steps.length) return '';
  return result.ok ? `Finished: ${player.steps.length} instructions followed.` : 'Stopped early. This is only part of the drawing.';
}

// Repaints text that depends on the playback position; cheap enough per change.
export function paint(app) {
  const { state, ui, editor, renderer } = app, p = state.player;
  ui.play.textContent = playLabel(state);
  ui.play.disabled = p.done || !p.steps.length;
  const key = `${p.index}|${state.selected}|${document.body.className}`;
  if (key === state.shown) return;
  state.shown = key;
  ui.caption.textContent = caption(app);
  const events = state.result.events ?? [];
  const selected = events.find((e) => e.seq === state.selected) ?? p.current?.event ?? events.at(-1);
  editor.mark(selected?.line ?? 0, app.failingLine());
  if (!document.body.classList.contains('engineer')) return ui.overlay.replaceChildren();
  const step = p.steps.find((s) => s.event === selected);
  showEvent(events, selected, p.pose(), p.progress > 0, (seq) => app.select(seq));
  drawOverlay(ui.overlay, renderer, step);
}

export function bindControls(app) {
  const { state, ui } = app, moved = () => { state.selected = null; };
  ui.run.onclick = () => app.run();
  ui.play.onclick = () => { state.playing = !state.playing && !state.player.done; moved(); };
  ui.step.onclick = () => { state.playing = false; state.player.step(); moved(); };
  ui.reset.onclick = () => { state.playing = false; state.player.reset(); moved(); };
  ui.replay.onclick = () => { state.player.reset(); state.playing = true; moved(); };
  ui.speed.oninput = () => { ui.speedOut.value = `${speed(ui)}×`; ui.speed.setAttribute('aria-valuetext', `${speed(ui)} times`); };
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented) return;
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); return app.run(); }
    if (e.altKey && ['1', '2', '3'].includes(e.key)) { e.preventDefault(); return app.setMode(['wonder', 'creator', 'engineer'][e.key - 1]); }
    if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
    const action = { ' ': ui.play, ArrowRight: ui.step, Home: ui.reset, r: ui.replay, R: ui.replay }[e.key];
    if (action && !(e.key === ' ' && e.target.matches?.('button, summary'))) { e.preventDefault(); action.click(); }
  });
}

export function startLoop(app) {
  let last = performance.now();
  const frame = (now) => {
    const { state } = app;
    if (state.playing) state.player.advance(Math.min(100, now - last), speed(app.ui));
    last = now;
    if (state.player.done) state.playing = false;
    app.renderer.frame(state.player);
    paint(app);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
