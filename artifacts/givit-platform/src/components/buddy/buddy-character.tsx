import { useId, useMemo } from "react";

// Tag: a little gift tag with a face, tied by its string to a small gift box.
// One inline SVG with named groups so CSS (see .tag-* in index.css) can
// animate the parts independently: no image assets, themeable, tiny.

export type TagMood = "idle" | "walk" | "talk" | "think" | "celebrate" | "sleep" | "catch";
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

const EMBER = "#e5593f";
const CREAM = "#ffe9dc";
const PEACH = "#f6b99d";
const SHADE = "#e9977a";
const INK = "#1c1411";
const STRING = "#ff8a66";

export function BuddyCharacter({ mood = "idle", outfit = "none", facing = "right", look, size = 56, className = "" }: Props) {
  const uid = useId().replace(/:/g, "");
  // Blink every 3-6 seconds, a different rhythm per mount so two Tags
  // (or a re-mount) never blink in lockstep.
  const blink = useMemo(() => `${(3 + Math.random() * 3).toFixed(2)}s`, []);
  const lx = Math.max(-1, Math.min(1, look?.x ?? 0)) * 1.5;
  const ly = Math.max(-1, Math.min(1, look?.y ?? 0)) * 1.3 + (mood === "think" ? -1.4 : 0);
  const asleep = mood === "sleep";
  const open = mood === "celebrate" || mood === "think" || mood === "catch";
  const lidShift = mood === "think" ? -2.5 : open ? -7 : 0;
  const g = (n: string) => `${n}-${uid}`;
  const BEAN = "M32 6 C 48 6, 57 20, 57 38 C 57 54, 47 63, 32 63 C 17 63, 7 54, 7 38 C 7 20, 16 6, 32 6 Z";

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
        {/* soft, slightly see-through: bright cream up top, warm peach at the edges */}
        <radialGradient id={g("body")} cx="0.42" cy="0.32" r="0.85">
          <stop offset="0" stopColor="#fffaf6" stopOpacity="0.98" />
          <stop offset="0.55" stopColor={CREAM} stopOpacity="0.95" />
          <stop offset="1" stopColor={PEACH} stopOpacity="0.86" />
        </radialGradient>
        <linearGradient id={g("limb")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={CREAM} />
          <stop offset="1" stopColor={SHADE} />
        </linearGradient>
      </defs>

      <ellipse cx="32" cy="76" rx="22" ry="2.6" fill="#000" opacity="0.18" className="tag-shadow" />

      <g className="tag-all">
        {/* short, round legs */}
        <g id="legL" className="tag-leg tag-legL">
          <rect x="18" y="54" width="10" height="13" rx="5" fill={`url(#${g("limb")})`} />
          <ellipse cx="22" cy="68.5" rx="7" ry="3.8" fill={SHADE} />
        </g>
        <g id="legR" className="tag-leg tag-legR">
          <rect x="36" y="54" width="10" height="13" rx="5" fill={`url(#${g("limb")})`} />
          <ellipse cx="42" cy="68.5" rx="7" ry="3.8" fill={SHADE} />
        </g>

        {/* the little gift box he drags along on its string */}
        <g id="box" className="tag-box">
          <rect x="51" y="62" width="17" height="11" rx="3" fill="#fff6ef" fillOpacity="0.95" stroke={EMBER} strokeWidth="1.1" />
          <rect x="58.2" y="62" width="2.6" height="11" fill={EMBER} opacity="0.85" />
          <g id="lid" style={{ transform: `translateY(${lidShift}px) rotate(${open ? -8 : 0}deg)`, transformOrigin: "0% 100%", transition: "transform 240ms cubic-bezier(.3,1.4,.5,1)" }}>
            <rect x="49.5" y="57.5" width="20" height="5.2" rx="2.4" fill="#fff6ef" fillOpacity="0.97" stroke={EMBER} strokeWidth="1.1" />
            <rect x="58.2" y="57.5" width="2.6" height="5.2" fill={EMBER} opacity="0.85" />
          </g>
          {mood === "celebrate" && (
            <g className="tag-sparkles">
              <path className="tag-spark s1" d="M59 52 l1.4 3 3 1.4 -3 1.4 -1.4 3 -1.4 -3 -3 -1.4 3 -1.4z" fill="#ffd166" />
              <path className="tag-spark s2" d="M66 47 l1 2 2 1 -2 1 -1 2 -1 -2 -2 -1 2 -1z" fill="#fff" />
              <path className="tag-spark s3" d="M53 46 l1 2 2 1 -2 1 -1 2 -1 -2 -2 -1 2 -1z" fill="#ffd166" />
            </g>
          )}
        </g>
        {/* the string: the one flowing line, swaying as he moves */}
        <g className="tag-flow tag-flowA">
          <path id="string" className="tag-string" d="M34 15 C 52 6 70 30 60 60" fill="none" stroke={STRING} strokeWidth="1.8" strokeLinecap="round" opacity="0.9" />
        </g>

        {/* small rounded arms */}
        <g className="tag-arm tag-armL">
          <g transform="rotate(16 9 37)">
            <rect x="3" y="35" width="8" height="15" rx="4" fill={`url(#${g("limb")})`} />
          </g>
        </g>
        <g className="tag-arm tag-armR">
          <g transform="rotate(-16 55 37)">
            <rect x="53" y="35" width="8" height="15" rx="4" fill={`url(#${g("limb")})`} />
          </g>
        </g>

        {/* body: one soft, rotund blob */}
        <g id="body" className="tag-body">
          <path d={BEAN} fill={`url(#${g("body")})`} />
          <path d={BEAN} fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="1.2" />
          <ellipse cx="21" cy="20" rx="6" ry="8.5" fill="#fff" opacity="0.38" transform="rotate(26 21 20)" />
          {/* the gift tag's punched hole */}
          <circle cx="32" cy="14.5" r="2.4" fill="#fff" opacity="0.9" />
          <circle cx="32" cy="14.5" r="2.4" fill="none" stroke={EMBER} strokeWidth="1" opacity="0.7" />
        </g>

        {/* the bow, in GIVIT ember: ears when listening, droops when asleep */}
        <g id="bow" className="tag-bow">
          <ellipse className="tag-bowL" cx="25.5" cy="5" rx="6" ry="3.4" fill={EMBER} transform="rotate(-20 25.5 5)" />
          <ellipse className="tag-bowR" cx="38.5" cy="5" rx="6" ry="3.4" fill={EMBER} transform="rotate(20 38.5 5)" />
          <circle cx="32" cy="6.5" r="2.5" fill="#cf4a31" />
        </g>

        {/* face: small bead eyes and a gentle smile */}
        <g id="face">
          {asleep ? (
            <g stroke={INK} strokeWidth="1.9" strokeLinecap="round" fill="none">
              <path d="M19.5 34 q4.5 3 9 0" />
              <path d="M35.5 34 q4.5 3 9 0" />
            </g>
          ) : (
            <g className="tag-eyes" style={{ animationDuration: blink }}>
              {[24, 40].map((cx, i) => (
                <g key={cx} id={i === 0 ? "eyeL" : "eyeR"}>
                  <ellipse cx={cx + lx} cy={33 + ly} rx="2.9" ry="3.7" fill={INK} />
                  <circle cx={cx + lx - 0.9} cy={31.5 + ly} r="1" fill="#fff" opacity="0.95" />
                </g>
              ))}
            </g>
          )}
          <g id="mouth" className={mood === "talk" ? "tag-mouth-talk" : undefined}>
            {mood === "talk" || mood === "catch" ? (
              <ellipse cx="32" cy="43.5" rx="3" ry="2.6" fill={INK} />
            ) : mood === "celebrate" ? (
              <path d="M26 40.5 q6 9 12 0 z" fill={INK} />
            ) : asleep ? (
              <ellipse cx="32" cy="43" rx="1.5" ry="1.1" fill={INK} opacity="0.75" />
            ) : mood === "think" ? (
              <path d="M28.5 43 h7" stroke={INK} strokeWidth="1.9" strokeLinecap="round" />
            ) : (
              <path d="M26.5 41 q5.5 5.5 11 0" stroke={INK} strokeWidth="1.9" strokeLinecap="round" fill="none" />
            )}
          </g>
          <ellipse cx="17.5" cy="41" rx="3" ry="1.9" fill="#ff8a66" opacity="0.22" />
          <ellipse cx="46.5" cy="41" rx="3" ry="1.9" fill="#ff8a66" opacity="0.22" />
        </g>

        {/* seasonal outfit */}
        <g id="outfit">
          {outfit === "santa-hat" && (
            <g transform="rotate(-10 30 4) translate(0 -2)">
              <path d="M18 8 Q30 -14 44 6 Z" fill="#d62839" />
              <rect x="16" y="5" width="30" height="5" rx="2.5" fill="#fff" />
              <circle cx="44" cy="-6" r="3.4" fill="#fff" />
            </g>
          )}
          {outfit === "party-hat" && (
            <g transform="rotate(10 34 4) translate(0 -2)">
              <path d="M26 8 L34 -14 L42 8 Z" fill="#7c5cff" />
              <path d="M29.5 0 L38.5 0 M28 4.5 L40 4.5" stroke="#ffd166" strokeWidth="1.6" />
              <circle cx="34" cy="-14.5" r="2.4" fill="#ffd166" />
            </g>
          )}
          {outfit === "heart" && (
            <path d="M46 24 c-2.6-3.6-7-1.2-5.2 2 c1 1.6 3.2 3 5.2 4.4 c2-1.4 4.2-2.8 5.2-4.4 c1.8-3.2-2.6-5.6-5.2-2z" fill="#ff4d79" stroke="#fff" strokeWidth="0.8" />
          )}
        </g>

        {asleep && (
          <g className="tag-zzz" fill={EMBER} fontWeight="700" fontFamily="system-ui, sans-serif">
            <text className="z1" x="52" y="6" fontSize="9">z</text>
            <text className="z2" x="59" y="-2" fontSize="7">z</text>
          </g>
        )}
      </g>
    </svg>
  );
}
