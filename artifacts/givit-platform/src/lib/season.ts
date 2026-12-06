import { useMemo } from "react";
import { useSearch } from "wouter";

// One definition of "what time of year is it for gifting", used by every
// seasonal touch on the site: the snow / hearts / confetti layer, the
// header garland, the footer icicles, the home hero chip and countdown,
// the marketplace ranking boost, Gift AI's starter prompts, the page title
// and Tag's outfit and speech bubbles. Adding a season is adding one entry
// to SEASONS below.

export type SeasonId =
  | "christmas"
  | "new-year"
  | "valentines"
  | "mothers-day"
  | "graduation"
  | "fathers-day"
  | "back-to-school"
  | "halloween"
  | "default";

export type SeasonDecorations = {
  snow?: boolean;
  garland?: boolean;
  icicles?: boolean;
  hearts?: boolean;
  confetti?: boolean;
};

export type Season = {
  id: SeasonId;
  /** "Christmas" */
  label: string;
  /** "Updated for Christmas" */
  headlineChip: string;
  /** What the countdown counts down to ("Christmas"); absent = no countdown. */
  countdownLabel?: string;
  decorations: SeasonDecorations;
  /** Occasion tags (the ones catalog products carry) that count as "in season", strongest first. */
  occasions: string[];
  /** Short label for seasonal picks ("Holiday pick"). */
  pickLabel: string;
  tagOutfit: "santa-hat" | "party-hat" | "heart" | "none";
  tagLines: string[];
  /** Gift AI starter chips that fit the moment, shown ahead of the evergreen ones. */
  starterPrompts: { label: string; prompt: string }[];
  /** <title> and meta description while this season is active. */
  title: string;
  description: string;
};

type SeasonDef = Omit<Season, "id"> & {
  id: SeasonId;
  /** Active window for a given year (inclusive of both days). */
  window: (year: number) => [Date, Date];
  /** The day the countdown counts to, for a given year. */
  target?: (year: number) => Date;
};

const d = (year: number, month: number, day: number) => new Date(year, month - 1, day);

// nth weekday of a month, e.g. 2nd Sunday of May.
function nthWeekday(year: number, month: number, weekday: number, n: number) {
  const first = new Date(year, month - 1, 1);
  const offset = (7 + weekday - first.getDay()) % 7;
  return new Date(year, month - 1, 1 + offset + (n - 1) * 7);
}

const SEASONS: SeasonDef[] = [
  {
    id: "christmas",
    label: "Christmas",
    headlineChip: "Updated for Christmas",
    countdownLabel: "Christmas",
    decorations: { snow: true, garland: true, icicles: true },
    occasions: ["christmas", "stocking stuffer", "holiday"],
    pickLabel: "Holiday pick",
    tagOutfit: "santa-hat",
    tagLines: ["Who's still left on your Christmas list?", "I can find a stocking stuffer in under a minute."],
    starterPrompts: [
      { label: "Stocking stuffer", prompt: "Stocking stuffer for my sister, under $25, loves cozy things and small treats" },
      { label: "Secret Santa", prompt: "Secret Santa gift for a coworker, $25 budget, nothing too personal" },
    ],
    title: "Christmas gifts they'll actually love | GIVIT",
    description: "GIVIT remembers the people you love, then finds the best Christmas gift for your budget across Amazon, Etsy, eBay and more.",
    window: (y) => [d(y, 11, 15), d(y, 12, 26)],
    target: (y) => d(y, 12, 25),
  },
  {
    id: "new-year",
    label: "New Year's",
    headlineChip: "Updated for the New Year",
    countdownLabel: "New Year's Day",
    decorations: { confetti: true, icicles: true },
    occasions: ["new year", "holiday", "birthday"],
    pickLabel: "New Year pick",
    tagOutfit: "party-hat",
    tagLines: ["Happy New Year! Anyone's birthday coming up?", "Let's get ahead of January's dates."],
    starterPrompts: [{ label: "New Year gift", prompt: "New Year gift for a friend who likes fresh starts, under $40, loves journaling and planners" }],
    title: "New Year gifts and fresh starts | GIVIT",
    description: "Start the year knowing every date that matters. GIVIT remembers your people and finds the right gift for your budget.",
    window: (y) => [d(y, 12, 27), d(y + 1, 1, 2)],
    target: (y) => d(y + 1, 1, 1),
  },
  {
    id: "valentines",
    label: "Valentine's Day",
    headlineChip: "Updated for Valentine's Day",
    countdownLabel: "Valentine's Day",
    decorations: { hearts: true },
    occasions: ["valentine's day", "anniversary"],
    pickLabel: "Valentine's pick",
    tagOutfit: "heart",
    tagLines: ["Valentine's Day is coming. Want 3 ideas?", "Tell me what they love and I'll find something thoughtful."],
    starterPrompts: [
      { label: "Valentine's", prompt: "Valentine's Day gift for my partner, $60 budget, loves coffee and handwritten things" },
      { label: "Galentine's", prompt: "Galentine's gift for my best friend, under $30, loves candles and funny cards" },
    ],
    title: "Valentine's gifts they'll actually love | GIVIT",
    description: "GIVIT remembers what they love, then finds the best Valentine's gift for your budget across Amazon, Etsy, eBay and more.",
    window: (y) => [d(y, 1, 15), d(y, 2, 14)],
    target: (y) => d(y, 2, 14),
  },
  {
    id: "mothers-day",
    label: "Mother's Day",
    headlineChip: "Updated for Mother's Day",
    countdownLabel: "Mother's Day",
    decorations: {},
    occasions: ["mother's day"],
    pickLabel: "Mother's Day pick",
    tagOutfit: "heart",
    tagLines: ["Mother's Day is close. Want 3 picks for Mom?"],
    starterPrompts: [{ label: "Mother's Day", prompt: "Mother's Day gift for my mom, $50 budget, loves gardening and cooking, avoid clutter" }],
    title: "Mother's Day gifts she'll actually love | GIVIT",
    description: "GIVIT remembers what she loves, then finds the best Mother's Day gift for your budget.",
    window: (y) => [d(y, 4, 15), nthWeekday(y, 5, 0, 2)],
    target: (y) => nthWeekday(y, 5, 0, 2),
  },
  {
    id: "graduation",
    label: "Graduation",
    headlineChip: "Updated for graduation season",
    decorations: { confetti: true },
    occasions: ["graduation"],
    pickLabel: "Graduation pick",
    tagOutfit: "party-hat",
    tagLines: ["Know a graduate? I can find a gift they'll keep."],
    starterPrompts: [{ label: "Graduation", prompt: "Graduation gift for a student, $80 budget, likes tech, studying, and travel" }],
    title: "Graduation gifts that last | GIVIT",
    description: "GIVIT finds the best graduation gift for your budget across Amazon, Etsy, eBay and more.",
    window: (y) => [d(y, 5, 15), d(y, 5, 31)],
  },
  {
    id: "fathers-day",
    label: "Father's Day",
    headlineChip: "Updated for Father's Day",
    countdownLabel: "Father's Day",
    decorations: {},
    occasions: ["father's day", "graduation"],
    pickLabel: "Father's Day pick",
    tagOutfit: "none",
    tagLines: ["Father's Day is coming. Want 3 picks for Dad?"],
    starterPrompts: [{ label: "Father's Day", prompt: "Father's Day gift for my dad, under $75, likes tools, coffee, and the outdoors" }],
    title: "Father's Day gifts he'll actually use | GIVIT",
    description: "GIVIT remembers what he loves, then finds the best Father's Day gift for your budget.",
    window: (y) => [d(y, 6, 1), nthWeekday(y, 6, 0, 3)],
    target: (y) => nthWeekday(y, 6, 0, 3),
  },
  {
    id: "back-to-school",
    label: "Back to school",
    headlineChip: "Updated for back to school",
    decorations: {},
    occasions: ["back to school", "thank you", "birthday"],
    pickLabel: "Back-to-school pick",
    tagOutfit: "none",
    tagLines: ["Teacher gifts and dorm gifts? I've got ideas."],
    starterPrompts: [{ label: "Teacher gift", prompt: "Thank-you gift for a teacher who loves pens and journaling, under $30" }],
    title: "Back-to-school and teacher gifts | GIVIT",
    description: "GIVIT finds the best back-to-school and teacher gifts for your budget.",
    window: (y) => [d(y, 8, 15), d(y, 9, 15)],
  },
  {
    id: "halloween",
    label: "Halloween",
    headlineChip: "Updated for Halloween",
    countdownLabel: "Halloween",
    decorations: {},
    occasions: ["halloween", "birthday"],
    pickLabel: "Halloween pick",
    tagOutfit: "none",
    tagLines: ["Spooky season! Fun gifts for the whole family?"],
    starterPrompts: [{ label: "Halloween", prompt: "Halloween gift for a kid who loves costumes and candy, under $25" }],
    title: "Halloween gifts for the whole family | GIVIT",
    description: "GIVIT finds fun Halloween gifts for your budget.",
    window: (y) => [d(y, 10, 1), d(y, 10, 31)],
    target: (y) => d(y, 10, 31),
  },
];

const DEFAULT_SEASON: Season = {
  id: "default",
  label: "Gifting",
  headlineChip: "Gifts only, all year",
  decorations: {},
  occasions: ["birthday", "thank you", "housewarming"],
  pickLabel: "Seasonal pick",
  tagOutfit: "none",
  tagLines: ["Tell me who you're shopping for and I'll remember them."],
  starterPrompts: [],
  title: "GIVIT: AI Gift Intelligence",
  description: "GIVIT remembers the people you love: their interests, their dates, what you gave last time. Then it finds the right gift, for less.",
};

const PREVIEW_KEY = "givit:season-preview";

function startOfDay(now: Date) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function strip(def: SeasonDef): Season {
  const { window: _w, target: _t, ...season } = def;
  return season;
}

// `?season=valentines` previews a season on any page (and sticks for the
// tab's session); `?season=off` clears it. Lets the team check the next
// season's look without waiting for the date.
function previewOverride(search: string): SeasonDef | "default" | null {
  let id: string | null = null;
  try {
    const q = new URLSearchParams(search).get("season");
    if (q) {
      if (q === "off") window.sessionStorage.removeItem(PREVIEW_KEY);
      else window.sessionStorage.setItem(PREVIEW_KEY, q);
    }
    id = window.sessionStorage.getItem(PREVIEW_KEY);
  } catch {
    return null;
  }
  if (!id) return null;
  if (id === "default") return "default";
  return SEASONS.find((s) => s.id === id) ?? null;
}

export function getActiveSeason(now: Date = new Date(), search = typeof window === "undefined" ? "" : window.location.search): Season {
  if (typeof window !== "undefined") {
    const override = previewOverride(search);
    if (override === "default") return DEFAULT_SEASON;
    if (override) return strip(override);
  }
  const today = startOfDay(now).getTime();
  for (const def of SEASONS) {
    // A window can start in the previous calendar year (New Year's runs
    // Dec 27 to Jan 2), so test last year's and this year's.
    for (const year of [now.getFullYear() - 1, now.getFullYear()]) {
      const [start, end] = def.window(year);
      if (today >= start.getTime() && today <= end.getTime()) return strip(def);
    }
  }
  return DEFAULT_SEASON;
}

/** Whole days until the active season's date, or null when it has none (or has passed). */
export function seasonCountdown(season: Season, now: Date = new Date()): { days: number; label: string } | null {
  const def = SEASONS.find((s) => s.id === season.id);
  if (!def?.target || !season.countdownLabel) return null;
  const today = startOfDay(now);
  for (const year of [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1]) {
    const days = Math.round((def.target(year).getTime() - today.getTime()) / 86400000);
    if (days >= 0 && days <= 60) return { days, label: season.countdownLabel };
  }
  return null;
}

export function countdownText(c: { days: number; label: string }) {
  if (c.days === 0) return `${c.label} is today`;
  return `${c.days} day${c.days === 1 ? "" : "s"} to ${c.label}`;
}

export function useSeason(): Season {
  const search = useSearch();
  return useMemo(() => getActiveSeason(new Date(), search ? `?${search}` : ""), [search]);
}

/** How strongly a product's occasion tags match the season: lower is better, Infinity = not seasonal. */
export function seasonRank(occasions: string[] | undefined, season: Season): number {
  const tags = (occasions ?? []).map((o) => o.toLowerCase());
  const index = season.occasions.findIndex((o) => tags.includes(o));
  return index === -1 ? Number.POSITIVE_INFINITY : index;
}

// Kept so existing callers keep working: true while Christmas decorations are up.
export function isHolidaySeason(now: Date = new Date()): boolean {
  const s = getActiveSeason(now);
  return Boolean(s.decorations.snow || s.decorations.garland);
}
