import { useEffect, useRef } from "react";

// Hearts (Valentine's) and confetti (New Year's, graduation): the same
// quiet, behind-the-content canvas layer as SeasonalSnow, with different
// things drifting through it. Kept sparse and low-opacity so it reads as
// atmosphere and never competes with what someone is reading. Decoration
// only: no pointer events, hidden from assistive tech, off for reduced
// motion, and it stops drawing while the tab is hidden (rAF does that).

type Kind = "hearts" | "confetti";

type P = { x: number; y: number; size: number; speed: number; drift: number; phase: number; rot: number; spin: number; color: string; alpha: number };

const HEART_COLORS = ["229, 70, 120", "240, 110, 150", "255, 150, 175"];
const CONFETTI_COLORS = ["229, 89, 63", "255, 196, 120", "224, 70, 127", "125, 211, 252", "160, 220, 120"];

function drawHeart(ctx: CanvasRenderingContext2D, s: number) {
  ctx.beginPath();
  ctx.moveTo(0, s * 0.35);
  ctx.bezierCurveTo(-s, -s * 0.35, -s * 0.45, -s * 0.95, 0, -s * 0.4);
  ctx.bezierCurveTo(s * 0.45, -s * 0.95, s, -s * 0.35, 0, s * 0.35);
  ctx.closePath();
}

function SeasonalParticles({ kind }: { kind: Kind }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = 0;
    let h = 0;
    const hearts = kind === "hearts";
    const count = hearts ? 16 : 34;
    const colors = hearts ? HEART_COLORS : CONFETTI_COLORS;

    function resize() {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas!.width = w * dpr;
      canvas!.height = h * dpr;
      canvas!.style.width = `${w}px`;
      canvas!.style.height = `${h}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function spawn(p: P, scattered: boolean) {
      p.x = Math.random() * w;
      p.size = hearts ? 7 + Math.random() * 9 : 3 + Math.random() * 3.5;
      p.speed = hearts ? 14 + Math.random() * 16 : 22 + Math.random() * 24;
      p.drift = 8 + Math.random() * 16;
      p.phase = Math.random() * Math.PI * 2;
      p.rot = Math.random() * Math.PI * 2;
      p.spin = (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random() * 1.6);
      p.color = colors[Math.floor(Math.random() * colors.length)]!;
      p.alpha = hearts ? 0.22 + Math.random() * 0.2 : 0.35 + Math.random() * 0.25;
      // Hearts float up from the bottom; confetti falls from the top.
      p.y = scattered ? Math.random() * h : hearts ? h + p.size + Math.random() * h * 0.4 : -p.size - Math.random() * h * 0.4;
    }
    resize();
    const items: P[] = Array.from({ length: count }, () => {
      const p = { x: 0, y: 0, size: 0, speed: 0, drift: 0, phase: 0, rot: 0, spin: 0, color: "", alpha: 0 };
      spawn(p, true);
      return p;
    });
    window.addEventListener("resize", resize);

    let frame = 0;
    let last = performance.now();
    function tick(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx!.clearRect(0, 0, w, h);
      for (const p of items) {
        const x = p.x + Math.sin(p.phase) * p.drift;
        ctx!.save();
        ctx!.translate(x, p.y);
        ctx!.fillStyle = `rgba(${p.color}, ${p.alpha})`;
        if (hearts) {
          ctx!.rotate(Math.sin(p.phase) * 0.35);
          drawHeart(ctx!, p.size);
          ctx!.fill();
        } else {
          ctx!.rotate(p.rot);
          // Squashing the width as it spins reads as a flipping scrap of paper.
          ctx!.scale(Math.abs(Math.cos(p.rot * 1.3)) * 0.8 + 0.2, 1);
          ctx!.fillRect(-p.size, -p.size * 0.5, p.size * 2, p.size);
        }
        ctx!.restore();
        p.y += (hearts ? -p.speed : p.speed) * dt;
        p.phase += dt * 0.7;
        p.rot += p.spin * dt;
        if (hearts ? p.y < -p.size * 2 : p.y > h + p.size * 2) spawn(p, false);
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, [kind]);

  return <canvas ref={ref} className="pointer-events-none fixed inset-0 -z-[5]" aria-hidden="true" />;
}

export function FloatingHearts() {
  return <SeasonalParticles kind="hearts" />;
}

export function ConfettiBurst() {
  return <SeasonalParticles kind="confetti" />;
}
