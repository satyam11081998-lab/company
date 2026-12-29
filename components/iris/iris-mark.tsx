'use client';

import { useEffect, useRef } from 'react';

type Motion = 'idle' | 'engaged' | 'thinking';
const TAU = Math.PI * 2;
const samples = Array.from({ length: 101 }, (_, i) => {
  const t = i * TAU / 100;
  return { t, x: Math.cos(t), y: Math.sin(t) };
});

// Project a twisted band of luminous threads. Opposite edges meet after one turn.
// Compute the centre line and cross sections once per frame, then trace each thread.
function draw(ctx: CanvasRenderingContext2D, light: CanvasGradient, phase: number, energy: number) {
  ctx.clearRect(-64, -64, 128, 128);
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = light;
  ctx.lineCap = 'round';
  const turn = -.5 + .3 * Math.sin(phase * .47);
  const c = Math.cos(turn), s = Math.sin(turn);
  const band = samples.map(({ t, x, y }) => {
    const ripple = Math.sin(3 * t + phase);
    const r = 39 + 5 * ripple + 2 * Math.sin(phase * 1.6) - 4 * energy;
    const twist = t * 1.5 - phase * .82;
    const width = (14 + 2 * energy) * Math.cos(twist);
    const lift = 16 * Math.sin(twist);
    const ax = x * r;
    const ay = y * r * .79 + (6 + 2 * energy) * Math.sin(2 * t - phase);
    const dx = x * width, dy = y * width * .79 + lift * .76;
    return { x: ax * c - ay * s, y: ax * s + ay * c, dx: dx * c - dy * s, dy: dx * s + dy * c };
  });
  for (let i = -10; i <= 10; i++) {
    const w = i / 10;
    const edge = Math.abs(i) === 10;
    ctx.globalAlpha = edge ? .92 : .26 + w * w * .2;
    ctx.lineWidth = edge ? 1.55 : .88;
    ctx.beginPath();
    for (const p of band) ctx.lineTo(p.x + p.dx * w, p.y + p.dy * w);
    ctx.stroke();
  }
}

export default function IrisMark({ motion = 'idle', paused = false }: { motion?: Motion; paused?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const mode = useRef(motion);
  useEffect(() => { mode.current = motion; }, [motion]);
  useEffect(() => {
    const el = canvas.current;
    if (!el || paused) return;
    const ctx = el.getContext('2d');
    if (!ctx) {
      el.classList.add('iris-still');
      return;
    }
    ctx.setTransform(1.5, 0, 0, 1.5, 96, 96);
    const light = ctx.createLinearGradient(-37, -34, 30, 40);
    light.addColorStop(0, '#46cfff');
    light.addColorStop(.25, '#4664ff');
    light.addColorStop(.53, '#a177fd');
    light.addColorStop(.76, '#ff3d68');
    light.addColorStop(1, '#ff9362');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const trigger = el.closest('button');
    let frame = 0, last = 0, phase = .6, speed = 0;
    function animate(now: number) {
      if (!ctx) return;
      const busy = mode.current === 'thinking';
      const engaged = mode.current === 'engaged' || trigger?.matches(':hover, :focus-visible');
      const dt = Math.min((now - last) / 1000, .08);
      if (dt >= (busy || engaged ? 1 / 40 : 1 / 20)) {
        last = now;
        speed += ((busy ? 1 : engaged ? .45 : 0) - speed) * (1 - Math.exp(-dt * 5));
        phase += dt * (.46 + 2.15 * speed);
        draw(ctx, light, phase, speed);
      }
      frame = requestAnimationFrame(animate);
    }
    function sync() {
      cancelAnimationFrame(frame);
      if (document.hidden || !ctx) return;
      draw(ctx, light, phase, speed);
      if (!reduced.matches) frame = requestAnimationFrame(animate);
    }
    sync();
    reduced.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      cancelAnimationFrame(frame);
      reduced.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [paused]);
  return (
    <span aria-hidden className="iris-mark" data-motion={motion}>
      <canvas ref={canvas} width="192" height="192" />
    </span>
  );
}
