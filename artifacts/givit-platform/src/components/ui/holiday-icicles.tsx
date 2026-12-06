import { useId } from "react";

// A strip of icicles that hangs from whatever it is placed against -- the
// footer's top edge, mirroring the garland across the header. One
// repeating SVG tile of irregular icicles (the lengths are fixed, so they
// don't reshuffle on re-render), plus two that catch the light on a slow,
// offset loop. Decoration only: aria-hidden, no pointer events, and the
// glints are switched off under prefers-reduced-motion (see index.css).
const TILE_WIDTH = 240;
const HEIGHT = 30;

// x = centre of the icicle, w = width at the root, h = length.
const ICICLES = [
  { x: 14, w: 11, h: 15 },
  { x: 38, w: 8, h: 24 },
  { x: 58, w: 12, h: 12 },
  { x: 80, w: 9, h: 20 },
  { x: 104, w: 13, h: 27 },
  { x: 128, w: 8, h: 14 },
  { x: 148, w: 11, h: 22 },
  { x: 172, w: 9, h: 11 },
  { x: 194, w: 12, h: 25 },
  { x: 220, w: 9, h: 17 },
];

export function HolidayIcicles({ className = "" }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  const iceId = `${id}-ice`;
  const patternId = `${id}-tile`;
  const path = ICICLES.map(({ x, w, h }) => `M${x - w / 2} 0 L${x + w / 2} 0 L${x + 0.4} ${h} Q${x} ${h + 2.2} ${x - 0.4} ${h} Z`).join(" ");
  return (
    <div className={`relative ${className}`} style={{ height: HEIGHT }} aria-hidden="true">
      <svg width="100%" height={HEIGHT} className="absolute inset-0">
        <defs>
          <linearGradient id={iceId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#e6f4ff" stopOpacity="0.9" />
            <stop offset="0.55" stopColor="#8fcdf7" stopOpacity="0.75" />
            <stop offset="1" stopColor="#4fa8e8" stopOpacity="0.55" />
          </linearGradient>
          <pattern id={patternId} width={TILE_WIDTH} height={HEIGHT} patternUnits="userSpaceOnUse">
            <path d={path} fill={`url(#${iceId})`} />
            {/* A thin highlight down the left of each icicle, so they read as ice and not paper cut-outs. */}
            {ICICLES.map(({ x, w, h }) => (
              <line key={x} x1={x - w / 4} y1="1" x2={x - 0.2} y2={h - 2} stroke="#dff2ff" strokeOpacity="0.8" strokeWidth="1" strokeLinecap="round" />
            ))}
          </pattern>
        </defs>
        <rect width="100%" height={HEIGHT} fill={`url(#${patternId})`} />
      </svg>
      <span className="icicle-glint absolute top-0 h-full w-10" style={{ left: "18%", animationDelay: "0s" }} />
      <span className="icicle-glint absolute top-0 h-full w-10" style={{ left: "63%", animationDelay: "4.5s" }} />
    </div>
  );
}
