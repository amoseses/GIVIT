import { useId } from "react";

// GIVIT's identity, drawn as vectors so it is sharp at every size and needs
// no image or font to load.
//
// The mark keeps the original logo's idea -- a gift box split down the
// middle, cut through by one diagonal slit, with two open diamond loops for
// a bow -- redrawn on a clean grid.
//
// The wordmark is its own lettering, not a font: monoline capitals with
// square ends and sharp joins, and every letter cut by the same diagonal
// slit as the box, at the same angle and the same height. That slit is
// the thread that ties the name to the mark.

/** The slit's angle, in degrees above horizontal, shared by mark and wordmark. */
export const SLIT_ANGLE = 34;
const TAN = Math.tan((SLIT_ANGLE * Math.PI) / 180);

const EMBER = "#ff5a3d";
const CORAL = "#ff2f87";

// A slit as a band rising to the right through (cx, cy), `width` thick,
// long enough to cross anything `span` wide.
function slitBand(cx: number, cy: number, width: number, span: number) {
  const dx = span / 2;
  const dy = dx * TAN;
  // Perpendicular half-thickness, split into x / y offsets.
  const len = Math.hypot(1, TAN);
  const ox = (TAN / len) * (width / 2);
  const oy = (1 / len) * (width / 2);
  const ax = cx - dx;
  const ay = cy + dy;
  const bx = cx + dx;
  const by = cy - dy;
  return `M ${ax - ox} ${ay - oy} L ${bx - ox} ${by - oy} L ${bx + ox} ${by + oy} L ${ax + ox} ${ay + oy} Z`;
}

type MarkProps = {
  className?: string;
  /** Single colour (currentColor) instead of the ember-to-coral gradient. */
  mono?: boolean;
  /** Soft light around the box, as in the original artwork. For dark backgrounds. */
  glow?: boolean;
  title?: string;
};

/** The gift box mark on a 64 x 64 grid. */
export function GivitMark({ className = "", mono = false, glow = false, title }: MarkProps) {
  const id = useId().replace(/:/g, "");
  const fill = mono ? "currentColor" : `url(#gm-g-${id})`;
  // Box 42 wide x 32 tall, from (11, 25). The two halves meet at x = 32
  // with a 5-unit gap; the slit crosses both, rising to the right.
  return (
    <svg viewBox="0 0 64 64" className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <defs>
        <linearGradient id={`gm-g-${id}`} x1="10" y1="12" x2="54" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={EMBER} />
          <stop offset="1" stopColor={CORAL} />
        </linearGradient>
        <mask id={`gm-m-${id}`} maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">
          <rect width="64" height="64" fill="#fff" />
          <path d={slitBand(32, 42, 4.6, 74)} fill="#000" />
        </mask>
        {glow && (
          <filter id={`gm-f-${id}`} x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="2.6" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        )}
      </defs>
      <g fill={fill} filter={glow ? `url(#gm-f-${id})` : undefined}>
        <g mask={`url(#gm-m-${id})`}>
          {/* Left half: square top, rounded bottom-left corner. */}
          <path d="M 11 25 H 29.5 V 57 H 16 A 5 5 0 0 1 11 52 Z" />
          {/* Right half. */}
          <path d="M 34.5 25 H 53 V 52 A 5 5 0 0 1 48 57 H 34.5 Z" />
        </g>
        {/* Bow: two open diamonds meeting above the gap. */}
        <path fillRule="evenodd" d="M 30.5 23.5 L 16.5 14.5 L 13.5 4 L 24 7.5 Z M 25.62 17.71 L 18.91 13.39 L 17.46 8.36 L 22.5 10.04 Z" />
        <path fillRule="evenodd" d="M 33.5 23.5 L 47.5 14.5 L 50.5 4 L 40 7.5 Z M 38.38 17.71 L 45.09 13.39 L 46.53 8.36 L 41.49 10.04 Z" />
      </g>
    </svg>
  );
}

// ---- wordmark ----------------------------------------------------------------
// Letters on a cap height of 40 with a stroke of 7. Each glyph is drawn at
// its own origin and placed by x offset; each gets its own slit through its
// centre at 58% of the cap height.
const CAP = 40;
const STROKE = 7;
const GAP = 7.5;
const SLIT_Y = CAP * 0.58;
const SLIT_W = 2.6;

type Glyph = { w: number; draw: (key: string) => React.ReactNode };

const G: Glyph = {
  w: 34,
  draw: (key) => (
    // Elliptical bowl from upper right, counter-clockwise round to the
    // middle of the right side, then the bar in to the centre.
    <path
      key={key}
      d={`M ${17 + 13.5 * Math.cos(-0.66)} ${20 + 16.5 * Math.sin(-0.66)} A 13.5 16.5 0 1 0 30.5 20 L 18.5 20`}
      fill="none"
      stroke="currentColor"
      strokeWidth={STROKE}
      strokeLinecap="butt"
      strokeLinejoin="miter"
    />
  ),
};
const I: Glyph = { w: STROKE, draw: (key) => <rect key={key} x="0" y="0" width={STROKE} height={CAP} fill="currentColor" /> };
const V: Glyph = {
  w: 34,
  draw: (key) => <path key={key} d="M 0 0 H 7.6 L 17 27.6 L 26.4 0 H 34 L 20.8 40 H 13.2 Z" fill="currentColor" />,
};
const T: Glyph = {
  w: 30,
  draw: (key) => (
    <g key={key} fill="currentColor">
      <rect x="0" y="0" width="30" height={STROKE} />
      <rect x={(30 - STROKE) / 2} y="0" width={STROKE} height={CAP} />
    </g>
  ),
};

const WORD: Glyph[] = [G, I, V, I, T];
const WORD_WIDTH = WORD.reduce((sum, g) => sum + g.w, 0) + GAP * (WORD.length - 1);

/** "GIVIT" in its own lettering, in currentColor. Height follows the className (e.g. h-5). */
export function GivitWordmark({ className = "", title = "GIVIT" }: { className?: string; title?: string }) {
  const id = useId().replace(/:/g, "");
  let x = 0;
  const placed = WORD.map((glyph, i) => {
    const at = x;
    x += glyph.w + GAP;
    return { glyph, at, i };
  });
  return (
    <svg viewBox={`0 0 ${WORD_WIDTH} ${CAP}`} className={className} role="img" aria-label={title}>
      <defs>
        <mask id={`gw-m-${id}`} maskUnits="userSpaceOnUse" x="-4" y="-4" width={WORD_WIDTH + 8} height={CAP + 8}>
          <rect x="-4" y="-4" width={WORD_WIDTH + 8} height={CAP + 8} fill="#fff" />
          {placed.map(({ glyph, at, i }) => (
            <path key={i} d={slitBand(at + glyph.w / 2, SLIT_Y, SLIT_W, Math.max(glyph.w, 14) + 10)} fill="#000" />
          ))}
        </mask>
      </defs>
      <g mask={`url(#gw-m-${id})`}>
        {placed.map(({ glyph, at, i }) => (
          <g key={i} transform={`translate(${at} 0)`}>{glyph.draw(`g${i}`)}</g>
        ))}
      </g>
    </svg>
  );
}

/** Mark + wordmark side by side, the standard lockup. */
export function GivitLogo({ className = "", markClassName = "h-8 w-8", wordClassName = "h-[15px] w-auto", showWord = true, glow = false }: {
  className?: string;
  markClassName?: string;
  wordClassName?: string;
  showWord?: boolean;
  glow?: boolean;
}) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <GivitMark className={markClassName} glow={glow} title={showWord ? undefined : "GIVIT"} />
      {showWord && <GivitWordmark className={wordClassName} />}
    </span>
  );
}
