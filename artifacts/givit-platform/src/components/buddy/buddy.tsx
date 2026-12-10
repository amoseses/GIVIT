import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { animate, useMotionValue } from "framer-motion";
import { BuddyCharacter, type TagMood } from "./buddy-character";
import { BuddyBubble } from "./buddy-bubble";
import { pickBuddyLine, type BuddyLine } from "./buddy-lines";
import { useBuddyBrain } from "./use-buddy-brain";
import {
  BUDDY_CELEBRATE_EVENT, BUDDY_OPEN_EVENT, BUDDY_PREFS_EVENT,
  PANEL_MARGIN, PANEL_WIDTH, PRODUCT_DRAG_TYPE, isBuddyHidden, panelHeight, readBuddyPrefs, writeBuddyPrefs,
  type BuddyOpenDetail, type BuddyPrefs, type BuddyProduct,
} from "./buddy-events";
import { useSeason } from "@/lib/season";
import { useAuth } from "@/lib/auth/use-auth";
import { useRecipients } from "@/lib/hooks/use-recipients";
import { useIsMobile } from "@/hooks/use-mobile";

// Tag lives on every page. This is the shell: it reads the route, season,
// saved people and preferences, owns the panel, and hands movement to the
// brain. Nothing else in the app imports this file; features talk to Tag
// through buddy-events.

const BuddyPanel = lazy(() => import("./buddy-panel"));

const HIDDEN_PATHS = new Set(["/login", "/signup", "/forgot-password", "/reset-password", "/auth-callback"]);
const SIZE_DESKTOP = 56;
const SIZE_MOBILE = 44;
const DOCK_INSET = 76; // clears the feedback button in the corner
const BUBBLE_GAP_MS = 90_000;
const BUBBLE_MAX_PER_PAGE = 3;
const BUBBLE_SHOW_MS = 7000;

const session = {
  get<T>(key: string, fallback: T): T {
    try { const raw = sessionStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : fallback; } catch { return fallback; }
  },
  set(key: string, value: unknown) { try { sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ } },
};

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(mql.matches);
    mql.addEventListener("change", on);
    return () => mql.removeEventListener("change", on);
  }, []);
  return reduced;
}

function useBuddyPrefs() {
  const [prefs, setPrefs] = useState<BuddyPrefs>(readBuddyPrefs);
  useEffect(() => {
    const sync = () => setPrefs(readBuddyPrefs());
    window.addEventListener(BUDDY_PREFS_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener(BUDDY_PREFS_EVENT, sync); window.removeEventListener("storage", sync); };
  }, []);
  return prefs;
}

function typingSomewhere() {
  const el = document.activeElement as HTMLElement | null;
  return Boolean(el && (el.isContentEditable || el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT"));
}

export default function Buddy() {
  const [location, navigate] = useLocation();
  const path = location.split("?")[0] || "/";
  const season = useSeason();
  const { user, profile } = useAuth();
  const { recipients } = useRecipients(user);
  const isMobile = useIsMobile();
  const reduced = useReducedMotion();
  const prefs = useBuddyPrefs();

  const [sessionQuiet, setSessionQuiet] = useState(() => session.get("givit:buddy:quiet", false));
  const [panelOpen, setPanelOpen] = useState(false);
  const [openKey, setOpenKey] = useState(0);
  const [detail, setDetail] = useState<BuddyOpenDetail>({});
  const [thinking, setThinking] = useState(false);
  const [catching, setCatching] = useState(false);
  const [line, setLine] = useState<BuddyLine | null>(null);
  const [menu, setMenu] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const size = isMobile ? SIZE_MOBILE : SIZE_DESKTOP;
  const quiet = prefs.quiet || sessionQuiet;
  const hiddenRoute = HIDDEN_PATHS.has(path) || path.startsWith("/admin") || path.startsWith("/manager");
  const hidden = hiddenRoute || isBuddyHidden(prefs);
  // Dismissing speech bubbles only hushes the bubbles; Tag stays put only when
  // asked to (quiet mode) or when the device asks for less motion.
  const canRoam = !reduced && !prefs.quiet;

  // Where Tag sits while the panel is open: on its top-left edge.
  const perchX = panelOpen && !isMobile ? Math.max(12, window.innerWidth - PANEL_MARGIN - Math.min(PANEL_WIDTH, window.innerWidth - PANEL_MARGIN * 2) + 28) : null;

  const brain = useBuddyBrain({
    size,
    dockInset: DOCK_INSET,
    canRoam,
    still: reduced,
    hold: panelOpen || Boolean(line) || menu,
    perchX,
    rootRef,
  });

  // ---- vertical lift: above the footer, and onto the panel's edge ----------
  const footerLift = useMotionValue(0);
  const panelLift = useMotionValue(0);
  // The motion values drive plain elements directly: no motion components,
  // so none of framer-motion's renderer ships with Tag.
  const innerRef = useRef<HTMLDivElement>(null);
  const squashRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const apply = () => {
      const root = rootRef.current;
      const inner = innerRef.current;
      const squash = squashRef.current;
      // His own height off the floor is capped so a footer scrolling in under
      // him can never push him off the top of the screen.
      const floor = Math.max(footerLift.get(), panelLift.get());
      const raised = Math.max(floor, Math.min(floor + brain.lift.get(), window.innerHeight - 12 - size * 1.09 - 100));
      if (root) root.style.transform = `translate3d(${brain.x.get()}px, ${brain.y.get() - raised}px, 0)`;
      // Turns over around his middle; squashes against his feet.
      if (inner) inner.style.transform = `rotate(${brain.rotate.get()}deg)`;
      if (squash) squash.style.transform = `scaleY(${brain.scaleY.get()})`;
    };
    apply();
    const stops = [brain.x, brain.y, brain.rotate, brain.scaleY, brain.lift, footerLift, panelLift].map((mv) => mv.on("change", apply));
    return () => stops.forEach((off) => off());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hidden, size]);
  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const footer = document.querySelector("footer");
      const top = footer?.getBoundingClientRect().top ?? window.innerHeight;
      const overlap = Math.max(0, Math.min(420, window.innerHeight - top));
      if (Math.abs(overlap - footerLift.get()) >= 2) footerLift.set(overlap);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    // Pages fill in after they load, which moves the footer without any scroll.
    const grown = new ResizeObserver(schedule);
    grown.observe(document.body);
    return () => { grown.disconnect(); window.removeEventListener("scroll", schedule); window.removeEventListener("resize", schedule); if (frame) cancelAnimationFrame(frame); };
  }, [footerLift, path]);
  useEffect(() => {
    const target = panelOpen && !isMobile ? panelHeight() + PANEL_MARGIN - 12 + 2 : 0;
    const c = animate(panelLift, target, { duration: reduced ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] });
    return () => c.stop();
  }, [panelOpen, isMobile, reduced, panelLift]);

  // ---- open / close ----------------------------------------------------------
  const open = useCallback((d: BuddyOpenDetail = {}) => {
    setDetail(d);
    setOpenKey((k) => k + 1);
    setPanelOpen(true);
    setLine(null);
    setMenu(false);
    brain.acknowledge();
  }, [brain]);
  const close = useCallback(() => { setPanelOpen(false); setThinking(false); }, []);

  useEffect(() => {
    const onOpen = (e: Event) => open((e as CustomEvent<BuddyOpenDetail>).detail ?? {});
    const onCelebrate = () => brain.celebrate();
    window.addEventListener(BUDDY_OPEN_EVENT, onOpen);
    window.addEventListener(BUDDY_CELEBRATE_EVENT, onCelebrate);
    return () => { window.removeEventListener(BUDDY_OPEN_EVENT, onOpen); window.removeEventListener(BUDDY_CELEBRATE_EVENT, onCelebrate); };
  }, [open, brain]);

  // Ctrl/Cmd+K and "/" open Tag, unless the person is typing.
  useEffect(() => {
    if (hidden) return;
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === "k" && (e.ctrlKey || e.metaKey) && !e.altKey) { e.preventDefault(); if (panelOpen) close(); else open({}); return; }
      if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !typingSomewhere()) { e.preventDefault(); open({}); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hidden, panelOpen, open, close]);

  // A route change closes the little bubble and starts a fresh page-view count.
  const pageRef = useRef({ since: Date.now(), shown: 0 });
  useEffect(() => { pageRef.current = { since: Date.now(), shown: 0 }; setLine(null); setMenu(false); }, [path]);

  // ---- speech bubbles ---------------------------------------------------------
  const lastBubbleAt = useRef(Date.now() - (BUBBLE_GAP_MS - 8000));
  const dismissals = useRef(session.get<number>("givit:buddy:dismissed", 0));
  const needsFirstPerson = Boolean(user && profile && recipients.length === 0);
  const inputs = useRef({ path, user, recipients, season, needsFirstPerson });
  inputs.current = { path, user, recipients, season, needsFirstPerson };

  const seen = useRef(new Set<string>(session.get<string[]>("givit:buddy:seen", [])));
  const hideTimer = useRef(0);

  useEffect(() => {
    if (hidden || quiet) { setLine(null); return; }
    const id = window.setInterval(() => {
      if (document.hidden || panelOpen || menu || typingSomewhere()) return;
      if (document.querySelector('[role="dialog"]:not([data-buddy-panel]), [data-vaul-drawer]')) return;
      const now = Date.now();
      if (now - lastBubbleAt.current < BUBBLE_GAP_MS) return;
      if (pageRef.current.shown >= BUBBLE_MAX_PER_PAGE) return;
      const cur = inputs.current;
      const next = pickBuddyLine({
        path: cur.path,
        dwell: (now - pageRef.current.since) / 1000,
        signedIn: Boolean(cur.user),
        recipients: cur.recipients,
        season: cur.season,
        seen: seen.current,
        firstVisit: seen.current.size === 0,
        needsFirstPerson: cur.needsFirstPerson,
      });
      if (!next) return;
      seen.current.add(next.id);
      session.set("givit:buddy:seen", Array.from(seen.current));
      lastBubbleAt.current = now;
      pageRef.current.shown += 1;
      setLine(next);
    }, 5000);
    return () => window.clearInterval(id);
  }, [hidden, quiet, panelOpen, menu]);

  useEffect(() => {
    if (!line) return;
    hideTimer.current = window.setTimeout(() => setLine(null), BUBBLE_SHOW_MS);
    return () => window.clearTimeout(hideTimer.current);
  }, [line]);

  const onBubbleAction = (l: BuddyLine) => {
    setLine(null);
    if (l.action?.href) navigate(l.action.href);
    else open(l.action?.open ?? {});
  };
  const onBubbleDismiss = () => {
    setLine(null);
    dismissals.current += 1;
    session.set("givit:buddy:dismissed", dismissals.current);
    // Dismissed three times: they'd like some quiet. Respect it for the session.
    if (dismissals.current >= 3) { session.set("givit:buddy:quiet", true); setSessionQuiet(true); }
  };

  // ---- menu: right-click or long-press -------------------------------------------
  const pressTimer = useRef(0);
  const longPressed = useRef(false);
  const startPress = () => {
    longPressed.current = false;
    pressTimer.current = window.setTimeout(() => { longPressed.current = true; setMenu(true); }, 550);
  };
  const endPress = () => window.clearTimeout(pressTimer.current);

  // ---- picking Tag up and carrying him around ------------------------------------
  // Press and drag anywhere on the page; let go and he falls back to the ground
  // where you left him. A plain click still opens him, and holding without
  // moving still opens the menu.
  const drag = useRef({ id: -1, startX: 0, startY: 0, active: false });
  const justDragged = useRef(false);
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || panelOpen) { startPress(); return; }
    drag.current = { id: e.pointerId, startX: e.clientX, startY: e.clientY, active: false };
    startPress();
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (d.id !== e.pointerId) return;
    if (!d.active) {
      if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 6) return;
      d.active = true;
      endPress();
      try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ignore */ }
      setLine(null);
      setMenu(false);
      brain.grab(d.startX, d.startY);
    }
    brain.carry(e.clientX, e.clientY);
  };
  const finishPointer = (e: React.PointerEvent) => {
    endPress();
    const d = drag.current;
    if (d.id !== e.pointerId) return;
    drag.current = { id: -1, startX: 0, startY: 0, active: false };
    if (d.active) {
      justDragged.current = true;
      window.setTimeout(() => { justDragged.current = false; }, 80);
      void brain.release();
    }
  };

  // ---- drag a product onto Tag ---------------------------------------------------
  const acceptsDrag = (e: React.DragEvent) => !isMobile && Array.from(e.dataTransfer.types).includes(PRODUCT_DRAG_TYPE);
  const onDrop = (e: React.DragEvent) => {
    if (!acceptsDrag(e)) return;
    e.preventDefault();
    setCatching(false);
    try {
      const product = JSON.parse(e.dataTransfer.getData(PRODUCT_DRAG_TYPE)) as BuddyProduct;
      if (product?.slug) { open({ product, prefill: undefined }); brain.celebrate(); }
    } catch { /* not ours */ }
  };

  // ---- mood ----------------------------------------------------------------------
  const mood: TagMood = useMemo(() => {
    if (brain.asleep && !panelOpen) return "sleep";
    if (catching || brain.action === "carried" || brain.action === "fall") return "catch";
    if (brain.action === "celebrate" || brain.action === "dance") return "celebrate";
    if (thinking) return "think";
    if (line) return "talk";
    if (brain.action === "walk" || brain.action === "dash") return "walk";
    return "idle";
  }, [brain.asleep, brain.action, panelOpen, catching, thinking, line]);

  if (hidden) return null;

  const onRightSide = typeof window !== "undefined" && brain.x.get() > window.innerWidth / 2;

  return (
    <>
      <div
        ref={rootRef}
        className="givit-buddy fixed bottom-3 left-0 z-[45] will-change-transform"
        style={{ width: size }}
      >
        <BuddyBubble
          line={panelOpen ? null : line}
          thinking={thinking && !panelOpen}
          align={onRightSide ? "right" : "left"}
          onAction={onBubbleAction}
          onDismiss={onBubbleDismiss}
        />

        {menu && (
          <div
            role="menu"
            aria-label="Tag settings"
            className="buddy-bubble absolute bottom-full right-0 z-10 mb-2 w-44 overflow-hidden rounded-xl border border-border bg-card py-1 text-xs shadow-xl"
          >
            {[
              { label: quiet ? "Quiet mode: on" : "Quiet mode", run: () => writeBuddyPrefs({ quiet: !prefs.quiet }) },
              { label: "Hide for today", run: () => writeBuddyPrefs({ hiddenUntil: Date.now() + 86_400_000 }) },
              { label: "Hide Tag", run: () => writeBuddyPrefs({ hidden: true }) },
            ].map((item) => (
              <button key={item.label} role="menuitem" type="button" onClick={() => { item.run(); setMenu(false); }} className="block w-full px-3 py-2 text-left font-medium text-foreground transition hover:bg-muted">
                {item.label}
              </button>
            ))}
            <p className="border-t border-border/60 px-3 py-1.5 text-[10px] text-muted-foreground">Turn Tag back on in Account.</p>
          </div>
        )}

        <div ref={innerRef} style={{ transformOrigin: "50% 58%" }}>
        <div ref={squashRef} style={{ transformOrigin: "50% 100%" }}>
          <button
            type="button"
            aria-label="Open GIVIT gift assistant"
            aria-expanded={panelOpen}
            onClick={() => { if (justDragged.current) return; if (longPressed.current) { longPressed.current = false; return; } if (panelOpen) close(); else open({}); }}
            onContextMenu={(e) => { e.preventDefault(); setMenu((v) => !v); }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={finishPointer}
            onPointerCancel={finishPointer}
            onLostPointerCapture={finishPointer}
            onMouseEnter={brain.wake}
            onDragEnter={(e) => { if (acceptsDrag(e)) { e.preventDefault(); setCatching(true); } }}
            onDragOver={(e) => { if (acceptsDrag(e)) e.preventDefault(); }}
            onDragLeave={() => setCatching(false)}
            onDrop={onDrop}
            className="relative -m-3 block cursor-grab touch-none select-none active:cursor-grabbing rounded-2xl p-3 outline-none focus-visible:ring-2 focus-visible:ring-givit-ember focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            style={{ width: size + 24 }}
          >
            <BuddyCharacter mood={mood} outfit={season.tagOutfit} facing={brain.facing} look={brain.look} size={size} />
          </button>
        </div>
        </div>
      </div>

      {panelOpen && (
        <Suspense fallback={null}>
          <BuddyPanel
            open={panelOpen}
            mobile={isMobile}
            detail={detail}
            openKey={openKey}
            outfit={season.tagOutfit}
            onClose={close}
            onExpand={() => { close(); navigate("/gift?from=tag"); }}
            onLoadingChange={setThinking}
          />
        </Suspense>
      )}
    </>
  );
}
