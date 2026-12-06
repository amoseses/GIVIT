import { countdownText, seasonCountdown, type Season } from "@/lib/season";
import { nextOccurrenceDate } from "@/lib/date-utils";
import type { Recipient } from "@/lib/hooks/use-recipients";
import type { BuddyOpenDetail } from "./buddy-events";

// What Tag says, and when. A local rules engine, not the AI: no cost, no
// latency, nothing sent anywhere. The first matching rule wins.

export type BuddyLine = {
  /** Stable id so a line is shown at most once per session. */
  id: string;
  text: string;
  /** What the button on the bubble does. */
  action?: { label: string; open?: BuddyOpenDetail; href?: string };
};

export type LineContext = {
  path: string;
  /** Seconds on the current page. */
  dwell: number;
  signedIn: boolean;
  recipients: Recipient[];
  season: Season;
  /** Ids already shown this session. */
  seen: Set<string>;
  /** True until the browser has ever shown a bubble. */
  firstVisit: boolean;
  /** Signed in with nobody saved yet. */
  needsFirstPerson: boolean;
  now?: Date;
};

const DAY = 86400000;

function daysUntil(dateStr: string, now: Date) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((nextOccurrenceDate(dateStr, now).getTime() - today) / DAY);
}

function when(days: number) {
  if (days <= 0) return "today";
  if (days === 1) return "tomorrow";
  return `in ${days} days`;
}

function slugToName(slug: string) {
  return slug.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
}

/** The closest saved date within three weeks, with whose it is. */
export function soonestDate(recipients: Recipient[], now = new Date(), window = 21) {
  let best: { person: Recipient; label: string; days: number } | null = null;
  for (const person of recipients) {
    for (const occ of person.occasions) {
      if (!occ.date) continue;
      const days = daysUntil(occ.date, now);
      if (days < 0 || days > window) continue;
      if (!best || days < best.days) best = { person, label: occ.label, days };
    }
  }
  return best;
}

export function pickBuddyLine(ctx: LineContext): BuddyLine | null {
  const now = ctx.now ?? new Date();
  const fresh = (l: BuddyLine) => (ctx.seen.has(l.id) ? null : l);

  // A guest's very first bubble is the hello, ahead of everything else.
  if (!ctx.signedIn && ctx.firstVisit) {
    const hello = fresh({
      id: "welcome",
      text: "Hi! I'm Tag. Tell me who you're shopping for 🎁",
      action: { label: "Start", open: {} },
    });
    if (hello) return hello;
  }

  // 1. A saved person's date is close.
  const soon = soonestDate(ctx.recipients, now);
  if (soon) {
    const first = soon.person.name.split(" ")[0] ?? soon.person.name;
    const line = fresh({
      id: `date:${soon.person.id}:${soon.label}`,
      text: `${first}'s ${soon.label.toLowerCase()} is ${when(soon.days)}. Want 3 picks?`,
      action: { label: "Show me", open: { personId: soon.person.id, personName: first } },
    });
    if (line) return line;
  }

  // 2. Browsing the Marketplace a while.
  if (ctx.path === "/products" && ctx.dwell >= 20) {
    const line = fresh({
      id: "market-budget",
      text: "Tell me a budget and I'll find the best one in here.",
      action: { label: "Ask Tag", open: {} },
    });
    if (line) return line;
  }

  // 3. Looking at one product a while.
  const productMatch = ctx.path.match(/^\/products\/([^/]+)$/);
  if (productMatch && ctx.dwell >= 15) {
    const slug = productMatch[1]!;
    const line = fresh({
      id: `cheaper:${slug}`,
      text: "Want me to check if this is cheaper somewhere else?",
      action: { label: "Check it", open: { prefill: `Find this cheaper: ${slugToName(slug)}` } },
    });
    if (line) return line;
  }

  // 4. A saved person with nothing known about what they like.
  if (ctx.path === "/people") {
    const blank = ctx.recipients.find((r) => !r.interests || r.interests.length === 0);
    if (blank) {
      const first = blank.name.split(" ")[0] ?? blank.name;
      const line = fresh({
        id: `interests:${blank.id}`,
        text: `Tell me what ${first}'s into and I'll remember it.`,
        action: { label: "Tell Tag", open: { personId: blank.id, personName: first } },
      });
      if (line) return line;
    }
  }

  // 5. Wishlist: the soft upsell for Gold.
  if (ctx.path === "/wishlist") {
    const line = fresh({
      id: "wishlist-watch",
      text: "Tell me who these are for and I'll help you narrow them down.",
      action: { label: "Ask Tag", open: {} },
    });
    if (line) return line;
  }

  // 6. The season.
  if (ctx.season.tagLines.length > 0) {
    const countdown = seasonCountdown(ctx.season, now);
    const idx = Math.floor(now.getTime() / DAY) % ctx.season.tagLines.length;
    const seasonLine = ctx.season.tagLines[idx]!;
    const text = countdown && countdown.days > 0 ? `${countdownText(countdown)}! ${seasonLine}` : seasonLine;
    const line = fresh({ id: `season:${ctx.season.id}`, text, action: { label: "Let's go", open: {} } });
    if (line) return line;
  }

  // 7. Signed in but nobody saved yet.
  if (ctx.needsFirstPerson) {
    const line = fresh({
      id: "first-person",
      text: "Add your first person and I'll start remembering for you.",
      action: { label: "Add someone", href: "/people" },
    });
    if (line) return line;
  }

  return null;
}
