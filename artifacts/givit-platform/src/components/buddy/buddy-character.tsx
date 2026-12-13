import { useId, useMemo } from "react";

// Tag: a little gift box with a face, mitten hands and stubby boots, in a soft
// chunky "toy" style. One inline SVG with named groups so CSS (see .tag-* in
// index.css) can animate the parts independently: no image assets, tiny.

export type TagMood = "idle" | "walk" | "talk" | "think" | "celebrate" | "sleep" | "catch" | "jump" | "throw" | "swing" | "float" | "pop";
export type TagOutfit = "santa-hat" | "party-hat" | "heart" | "none";

type Props = {
  mood?: TagMood;
  outfit?: TagOutfit;
  /** Which way Tag faces; the whole drawing mirrors. */
  facing?: "left" | "right";
  /** Where the eyes look, each axis -1..1 (toward the cursor). */
  look?: { x: number; y: number };
  size?: number;
  className?: string;
};

const INK = "#2a1712";
const DEEP = "#a8321f";

// Squared-off with a tight corner, so it reads as a box and never as an egg.
const BOX = "M9 22 H55 Q59 22 59 26 V60 Q59 66 53 66 H11 Q5 66 5 60 V26 Q5 22 9 22 Z";
const CONFETTI: Array<[number, number, string]> = [
  [-24, -26, "#ffc94a"], [-13, -36, "#7c5cff"], [-2, -30, "#2ec4b6"], [10, -38, "#ff4d79"],
  [22, -27, "#ffc94a"], [-30, -10, "#2ec4b6"], [30, -12, "#7c5cff"], [3, -44, "#fff3c4"],
];

export function BuddyCharacter({ mood = "idle", outfit = "none", facing = "right", look, size = 56, className = "" }: Props) {
  const uid = useId().replace(/:/g, "");
  // Blink every 3-6 seconds, a different rhythm per mount so two Tags
  // (or a re-mount) never blink in lockstep.
  const blink = useMemo(() => `${(3 + Math.random() * 3).toFixed(2)}s`, []);
  const lx = Math.max(-1, Math.min(1, look?.x ?? 0)) * 1.6;
  const ly = Math.max(-1, Math.min(1, look?.y ?? 0)) * 1.3 + (mood === "think" ? -1.4 : 0);
  const asleep = mood === "sleep";
  // Happy closed eyes, curved like a smile.
  const beaming = mood === "celebrate" || mood === "float" || mood === "pop" || mood === "swing";
  const g = (n: string) => `${n}-${uid}`;
  const fill = (n: string) => `url(#${g(n)})`;

  return (
    <svg
      viewBox="-8 -14 86 94"
      width={size}
      height={(size * 94) / 86}
      className={`tag tag-${mood} ${className}`}
      style={{ transform: facing === "left" ? "scaleX(-1)" : undefined, overflow: "visible" }}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        {/* matte, lit from the top left, darker towards the underside */}
        <radialGradient id={g("box")} cx="0.34" cy="0.2" r="1">
          <stop offset="0" stopColor="#ff9a7c" />
          <stop offset="0.5" stopColor="#ee6247" />
          <stop offset="1" stopColor="#bd3a26" />
        </radialGradient>
        <linearGradient id={g("lid")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff9e80" />
          <stop offset="1" stopColor="#e04f35" />
        </linearGradient>
        <linearGradient id={g("ribbon")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe08a" />
          <stop offset="1" stopColor="#f2ac2e" />
        </linearGradient>
        <radialGradient id={g("cream")} cx="0.4" cy="0.3" r="0.9">
          <stop offset="0" stopColor="#fffdf9" />
          <stop offset="0.7" stopColor="#ffeedd" />
          <stop offset="1" stopColor="#f5cdb0" />
        </radialGradient>
      </defs>

      <ellipse cx="32" cy="76" rx="24" ry="3" fill="#000" opacity="0.22" className="tag-shadow" />

      <g className="tag-all">
        {/* stubby legs in round boots */}
        {(["L", "R"] as const).map((side) => {
          const x = side === "L" ? 15 : 36;
          return (
            <g key={side} className={`tag-leg tag-leg${side}`}>
              <rect x={x + 1.5} y="60" width="10" height="11" rx="4.5" fill="#d94a32" />
              <path d={`M${x - 1} 75 q0 -7.5 7.5 -7.5 q8.5 0 8.5 7.5 z`} fill={fill("cream")} stroke="#e8b99a" strokeWidth="0.8" />
            </g>
          );
        })}

        {/* arms: chunky sleeves ending in soft mittens */}
        <g className="tag-arm tag-armL">
          <path d="M9 41 Q0 45 0 54" stroke="#e25a3f" strokeWidth="9" strokeLinecap="round" fill="none" />
          <circle cx="0" cy="55" r="5.6" fill={fill("cream")} stroke="#e8b99a" strokeWidth="0.8" />
        </g>
        <g className="tag-arm tag-armR">
          <path d="M55 41 Q64 45 64 54" stroke="#e25a3f" strokeWidth="9" strokeLinecap="round" fill="none" />
          <circle cx="64" cy="55" r="5.6" fill={fill("cream")} stroke="#e8b99a" strokeWidth="0.8" />
        </g>

        {/* the box */}
        <g className="tag-body">
          <path d={BOX} fill={fill("box")} />
          <rect x="27" y="22" width="10" height="44" fill={fill("ribbon")} />
          {/* underside shade and a soft rim of light */}
          <path d="M5 56 V60 Q5 66 11 66 H53 Q59 66 59 60 V56 Q46 63 32 63 Q18 63 5 56 Z" fill="#000" opacity="0.13" />
          <rect x="8" y="30" width="3.2" height="22" rx="1.6" fill="#fff" opacity="0.35" />
          {mood === "pop" && <ellipse cx="32" cy="23" rx="25" ry="3.6" fill={DEEP} />}
        </g>

        {/* face: a cosy cream window in the wrapping */}
        <g>
          <rect x="11.5" y="28.5" width="41" height="29" rx="13" fill="#000" opacity="0.14" />
          <rect x="12" y="29.5" width="40" height="28" rx="12.5" fill={fill("cream")} />
          {asleep ? (
            <g stroke={INK} strokeWidth="2.1" strokeLinecap="round" fill="none">
              <path d="M20 40 q4 3 8 0" />
              <path d="M36 40 q4 3 8 0" />
            </g>
          ) : beaming ? (
            <g stroke={INK} strokeWidth="2.4" strokeLinecap="round" fill="none">
              <path d="M20 41.5 q4 -5.5 8 0" />
              <path d="M36 41.5 q4 -5.5 8 0" />
            </g>
          ) : (
            <g className="tag-eyes" style={{ animationDuration: blink }}>
              {[24, 40].map((cx) => (
                <g key={cx}>
                  <ellipse cx={cx + lx} cy={40 + ly} rx="3.4" ry="4.3" fill={INK} />
                  <circle cx={cx + lx - 1.1} cy={38.2 + ly} r="1.35" fill="#fff" />
                  <circle cx={cx + lx + 1.2} cy={42 + ly} r="0.65" fill="#fff" opacity="0.9" />
                </g>
              ))}
            </g>
          )}
          <g className={mood === "talk" ? "tag-mouth-talk" : undefined}>
            {mood === "talk" || mood === "catch" || mood === "throw" ? (
              <ellipse cx="32" cy="50" rx="3" ry="2.8" fill={INK} />
            ) : beaming || mood === "jump" ? (
              <>
                <path d="M26.5 47 q5.5 10 11 0 z" fill={INK} />
                <path d="M29.5 51.2 q2.5 -2 5 0 q-2.500 2.200 -5 0 z" fill="#ff6f7d" />
              </>
            ) : asleep ? (
              <ellipse cx="32" cy="50" rx="1.6" ry="1.2" fill={INK} opacity="0.75" />
            ) : mood === "think" ? (
              <path d="M28.5 50 h7" stroke={INK} strokeWidth="2" strokeLinecap="round" />
            ) : (
              <path d="M27.5 48 q4.500 5 9 0" stroke={INK} strokeWidth="2.1" strokeLinecap="round" fill="none" />
            )}
          </g>
          <ellipse cx="17.500" cy="48.500" rx="4" ry="2.600" fill="#ff7d8e" opacity="0.5" />
          <ellipse cx="46.500" cy="48.500" rx="4" ry="2.600" fill="#ff7d8e" opacity="0.5" />
        </g>

        {/* lid and bow: they move together, popping open when he is delighted */}
        <g className="tag-lid">
          <rect x="1.500" y="15" width="61" height="13" rx="4" fill={fill("lid")} />
          <rect x="1.500" y="24.500" width="61" height="3.500" rx="1.700" fill="#000" opacity="0.13" />
          <rect x="4" y="17" width="20" height="2.600" rx="1.300" fill="#fff" opacity="0.4" />
          <rect x="27" y="15" width="10" height="13" fill={fill("ribbon")} />
          <g className="tag-bow">
            <path d="M30 14 C 24 -3, 8 -3, 11 7 C 13 14, 23 16, 30 14 Z" fill={fill("ribbon")} />
            <path d="M34 14 C 40 -3, 56 -3, 53 7 C 51 14, 41 16, 34 14 Z" fill={fill("ribbon")} />
            <path d="M26 11 C 22 3, 15 3, 16 7.500 C 17 11, 22 12, 26 11 Z" fill="#d98a17" />
            <path d="M38 11 C 42 3, 49 3, 48 7.500 C 47 11, 42 12, 38 11 Z" fill="#d98a17" />
            <rect x="27" y="8" width="10" height="9" rx="4" fill={fill("ribbon")} stroke="#d98a17" strokeWidth="0.800" />
          </g>

          {outfit === "santa-hat" && (
            <g transform="translate(-4 3) rotate(-22 12 12)">
              <path d="M2 14 Q10 -10 26 12 Z" fill="#c81d33" />
              <rect x="0" y="11" width="28" height="6" rx="3" fill="#fff" />
              <circle cx="3" cy="-1" r="4" fill="#fff" />
            </g>
          )}
          {outfit === "party-hat" && (
            <g transform="translate(36 2) rotate(18 14 12)">
              <path d="M5 14 L14 -12 L23 14 Z" fill="#7c5cff" />
              <path d="M10.500 -2 L17.500 -2 M7.500 6.500 L20.500 6.500" stroke="#ffd166" strokeWidth="2" />
              <circle cx="14" cy="-12.500" r="2.800" fill="#ffd166" />
            </g>
          )}
        </g>

        {outfit === "heart" && (
          <path d="M51 57 c-2.600-3.600-7-1.200-5.200 2 c1 1.600 3.200 3 5.200 4.400 c2-1.400 4.200-2.800 5.200-4.400 c1.800-3.200-2.600-5.600-5.200-2z" fill="#ff4d79" stroke="#fff" strokeWidth="0.800" />
        )}

        {/* parachute, for drifting back down */}
        {mood === "float" && (
          <g className="tag-chute">
            <path d="M-6 -22 L6 16 M20 -24 L22 14 M44 -24 L42 14 M70 -22 L58 16" stroke="#f5cdb0" strokeWidth="0.900" fill="none" />
            <path d="M-12 -20 C -6 -58, 70 -58, 76 -20 q-11 -7 -22 0 q-11 -7 -22 0 q-11 -7 -22 0 q-11 -7 -22 0 Z" fill="#ffc94a" />
            <path d="M10 -20 C 14 -54, 24 -48, 32 -48 C 40 -48, 50 -54, 54 -20 q-11 -7 -22 0 q-11 -7 -22 0 Z" fill="#ee6247" />
          </g>
        )}

        {mood === "pop" && (
          <g className="tag-confetti">
            {CONFETTI.map(([dx, dy, color], i) => (
              <rect key={i} x="30" y="20" width="4" height="6" rx="1" fill={color} style={{ "--dx": `${dx}px`, "--dy": `${dy}px`, animationDelay: `${i * 25}ms` } as React.CSSProperties} />
            ))}
          </g>
        )}

        {(mood === "celebrate" || mood === "swing") && (
          <g>
            <path className="tag-spark s1" d="M70 24 l1.8 3.800 3.800 1.800 -3.800 1.800 -1.800 3.800 -1.800 -3.800 -3.800 -1.800 3.800 -1.800z" fill="#ffd166" />
            <path className="tag-spark s2" d="M-6 20 l1.4 2.800 2.800 1.400 -2.800 1.400 -1.400 2.800 -1.400 -2.800 -2.800 -1.400 2.800 -1.400z" fill="#fff" />
            <path className="tag-spark s3" d="M60 0 l1.4 2.800 2.800 1.400 -2.800 1.400 -1.400 2.800 -1.400 -2.800 -2.800 -1.400 2.800 -1.400z" fill="#ffd166" />
          </g>
        )}

        {asleep && (
          <g className="tag-zzz" fill="#ee6247" fontWeight="700" fontFamily="system-ui, sans-serif">
            <text className="z1" x="62" y="6" fontSize="11">z</text>
            <text className="z2" x="69" y="-4" fontSize="8">z</text>
          </g>
        )}
      </g>
    </svg>
  );
}
