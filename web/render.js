// Canvas presentation of recorded operations: a trail layer drawn incrementally
// (no DOM element per operation) and a live layer for the explorer.
// Input is the player's unfolded steps: [{event, before, after}] with full states.

const MIN_HALF = 240; // smallest visible half-width, in world steps
const isMove = (step) => step.event.op === 'forward' || step.event.op === 'backward';
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const rgb = (c) => `rgb(${c.join(',')})`;

function bounds(steps) {
  let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
  for (const step of steps) for (const s of [step.before, step.after]) {
    x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); y0 = Math.min(y0, s.y); y1 = Math.max(y1, s.y);
  }
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, half: Math.max(MIN_HALF, 0.58 * Math.max(x1 - x0, y1 - y0)) };
}

export class Renderer {
  constructor(trail, live) {
    Object.assign(this, { trail, live, steps: [], drawn: 0, view: bounds([]) });
  }

  load(steps) { this.steps = steps; this.view = bounds(steps); this.redraw(0); this.resize(); }

  resize() {
    this.dpr = window.devicePixelRatio || 1;
    for (const c of [this.trail, this.live]) { c.width = c.clientWidth * this.dpr; c.height = c.clientHeight * this.dpr; }
    this.scale = Math.min(this.trail.width, this.trail.height) / 2 / this.view.half;
    this.redraw(this.drawn);
  }

  // Device pixels for world (x, y); css() gives CSS pixels for the SVG overlay.
  css(x, y) { return this.at(x, y).map((v) => v / this.dpr); }

  at(x, y) {
    return [this.trail.width / 2 + (x - this.view.cx) * this.scale, this.trail.height / 2 - (y - this.view.cy) * this.scale];
  }

  redraw(upto) {
    const ctx = this.trail.getContext('2d');
    ctx.clearRect(0, 0, this.trail.width, this.trail.height);
    this.grid(ctx);
    this.drawn = 0;
    this.drawTo(upto);
  }

  grid(ctx) {
    const raw = this.view.half / 4, p = 10 ** Math.floor(Math.log10(raw));
    const step = (raw / p >= 5 ? 5 : raw / p >= 2 ? 2 : 1) * p, span = this.view.half * 3;
    ctx.lineWidth = this.dpr;
    for (const [c, vertical] of [[this.view.cx, true], [this.view.cy, false]]) {
      for (let v = Math.ceil((c - span) / step) * step; v <= c + span; v += step) {
        ctx.strokeStyle = Math.abs(v) < step / 2 ? 'rgba(140,170,220,0.35)' : 'rgba(110,140,200,0.10)';
        this.line(ctx, vertical ? [v, -1e7] : [-1e7, v], vertical ? [v, 1e7] : [1e7, v]);
      }
    }
  }

  line(ctx, from, to) {
    ctx.beginPath(); ctx.moveTo(...this.at(...from)); ctx.lineTo(...this.at(...to)); ctx.stroke();
  }

  segment(ctx, step, t) {
    if (!isMove(step) || !step.before.pen) return;
    const { before: b, after: a } = step;
    ctx.strokeStyle = rgb(b.rgb); ctx.lineWidth = b.w * this.dpr; ctx.lineCap = 'round';
    this.line(ctx, [b.x, b.y], [b.x + (a.x - b.x) * t, b.y + (a.y - b.y) * t]);
  }

  drawTo(upto) {
    const ctx = this.trail.getContext('2d');
    for (; this.drawn < upto; this.drawn++) this.segment(ctx, this.steps[this.drawn], 1);
  }

  frame(player) {
    if (player.index < this.drawn) this.redraw(player.index); else this.drawTo(player.index);
    const ctx = this.live.getContext('2d');
    ctx.clearRect(0, 0, this.live.width, this.live.height);
    if (player.current) this.segment(ctx, player.current, player.progress);
    const moving = player.current && isMove(player.current) ? player.progress : 0;
    this.explorer(ctx, player.pose(), moving);
  }

  // A small shelled explorer: nose points along the heading, centre shows the pen.
  explorer(ctx, pose, phase) {
    const calm = reducedMotion(), r = 12 * this.dpr, colour = rgb(pose.rgb);
    const step = calm ? 0 : Math.sin(phase * Math.PI * 8) * r * 0.25;
    ctx.save();
    ctx.translate(...this.at(pose.x, pose.y));
    ctx.rotate((-pose.h * Math.PI) / 180);
    ctx.fillStyle = '#e8dcc0';
    for (const [fx, fy] of [[-r * 0.5 + step, -r * 0.85], [-r * 0.5 - step, r * 0.85], [r * 0.45 - step, -r * 0.8], [r * 0.45 + step, r * 0.8]]) {
      ctx.beginPath(); ctx.arc(fx, fy, r * 0.28, 0, 7); ctx.fill();
    }
    ctx.shadowColor = colour; ctx.shadowBlur = calm ? 0 : 12 * this.dpr;
    ctx.fillStyle = '#f6efe0';
    ctx.beginPath(); ctx.ellipse(0, 0, r * 1.15, r * 0.9, 0, 0, 7); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.moveTo(r * 1.05, -r * 0.42); ctx.lineTo(r * 1.75, 0); ctx.lineTo(r * 1.05, r * 0.42); ctx.fill();
    ctx.fillStyle = '#1d2030';
    ctx.beginPath(); ctx.arc(r * 0.55, -r * 0.32, r * 0.15, 0, 7); ctx.arc(r * 0.55, r * 0.32, r * 0.15, 0, 7); ctx.fill();
    ctx.strokeStyle = colour; ctx.lineWidth = 2 * this.dpr;
    ctx.beginPath(); ctx.arc(-r * 0.15, 0, r * 0.32, 0, 7);
    if (pose.pen) ctx.fill(); else ctx.stroke();
    ctx.restore();
  }
}
