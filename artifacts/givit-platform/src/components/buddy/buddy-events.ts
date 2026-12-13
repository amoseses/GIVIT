// The only coupling between Tag and the rest of the app. Features fire these
// window events; nothing imports the buddy directly, so the buddy chunk can
// stay lazy and be removed without touching anything else.

export const BUDDY_CELEBRATE_EVENT = "givit:buddy-celebrate";
export const BUDDY_OPEN_EVENT = "givit:buddy-open";
export const BUDDY_PREFS_EVENT = "givit:buddy-prefs";

export const PRODUCT_DRAG_TYPE = "application/x-givit-product";

export type BuddyProduct = {
  slug: string;
  name: string;
  priceLabel?: string;
  image?: string | null;
};

export type BuddyOpenDetail = {
  /** Text dropped into the chat (and sent) as soon as the panel opens. */
  prefill?: string;
  /** A saved person to shop for. */
  personId?: string;
  personName?: string;
  /** A product the shopper is asking about. */
  product?: BuddyProduct;
};

export function openBuddy(detail: BuddyOpenDetail = {}) {
  window.dispatchEvent(new CustomEvent<BuddyOpenDetail>(BUDDY_OPEN_EVENT, { detail }));
}

export function celebrateBuddy() {
  window.dispatchEvent(new CustomEvent(BUDDY_CELEBRATE_EVENT));
}

// ---- preferences (localStorage `givit:buddy`) ------------------------------

export type BuddyPrefs = {
  /** No speech bubbles. He still moves; "hidden" is how to get rid of him. */
  quiet: boolean;
  /** Tag is gone entirely until switched back on in Account > Preferences. */
  hidden: boolean;
  /** Epoch ms; Tag stays hidden until this passes ("Hide for today"). */
  hiddenUntil: number;
};

const KEY = "givit:buddy";
const DEFAULTS: BuddyPrefs = { quiet: false, hidden: false, hiddenUntil: 0 };

export function readBuddyPrefs(): BuddyPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULTS;
    return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<BuddyPrefs>) };
  } catch {
    return DEFAULTS;
  }
}

export function writeBuddyPrefs(patch: Partial<BuddyPrefs>) {
  const next = { ...readBuddyPrefs(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode: lasts until reload */ }
  window.dispatchEvent(new Event(BUDDY_PREFS_EVENT));
  return next;
}

// Dismissing three bubbles also hushes them until the tab is closed.
const SESSION_HUSH = "givit:buddy:quiet";

export function bubblesOn() {
  try { if (sessionStorage.getItem(SESSION_HUSH) === "true") return false; } catch { /* ignore */ }
  return !readBuddyPrefs().quiet;
}

export function setBubbles(on: boolean) {
  if (on) {
    try { sessionStorage.removeItem(SESSION_HUSH); sessionStorage.removeItem("givit:buddy:dismissed"); } catch { /* ignore */ }
  }
  writeBuddyPrefs({ quiet: !on });
}

export function isBuddyHidden(p: BuddyPrefs, now = Date.now()) {
  return p.hidden || p.hiddenUntil > now;
}

// ---- layout shared by the shell and the (lazy) panel -------------------------

export const PANEL_WIDTH = 400;
export const PANEL_MAX_HEIGHT = 600;
export const PANEL_MARGIN = 16;

export function panelHeight() {
  return Math.min(PANEL_MAX_HEIGHT, Math.max(360, window.innerHeight - 120));
}
