import { useEffect, useRef, useState } from "react";
import { animate, useMotionValue, type AnimationPlaybackControls } from "framer-motion";

// Tag's state machine: what he does when nobody is asking him anything.
//
// There is no per-frame JavaScript. Every move is a framer-motion tween on a
// transform (x / y / rotate / scaleY) that runs on the compositor; between
// moves a single timeout is pending. Everything pauses while the tab is hidden.

export type BrainAction = "idle" | "walk" | "hop" | "somersault" | "dash" | "peek" | "celebrate";

export type BrainOptions = {
  size: number;
  /** Gap from the right edge to the docked spot (clears the feedback button). */
  dockInset: number;
  /** Walking, dashing and peeking allowed (desktop, motion allowed, not quiet). */
  canRoam: boolean;
  /** Reduced motion: no hops, no flips, nothing that travels. */
  still: boolean;
  /** Hold position: the panel is open, or a bubble is being read. */
  hold: boolean;
  /** Sit at this x instead of the dock (on the panel's top edge). */
  perchX: number | null;
  /** The element, for reading where Tag is when looking at the cursor. */
  rootRef: React.RefObject<HTMLElement | null>;
};

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const EDGE_PAD = 12;
const SLEEP_AFTER_MS = 60_000;
const NEAR_CURSOR_PX = 120;

function typingSomewhere() {
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT";
}

// Any open dialog, sheet or drawer that is not Tag's own panel.
function modalOpen() {
  return Boolean(document.querySelector('[role="dialog"]:not([data-buddy-panel]), [data-vaul-drawer]'));
}

export function useBuddyBrain(opts: BrainOptions) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotate = useMotionValue(0);
  const scaleY = useMotionValue(1);

  const [action, setAction] = useState<BrainAction>("idle");
  const [facing, setFacing] = useState<"left" | "right">("left");
  const [asleep, setAsleep] = useState(false);
  const [look, setLook] = useState({ x: 0, y: 0 });

  const o = useRef(opts);
  o.current = opts;

  const busy = useRef(false);
  const dead = useRef(false);
  const playing = useRef<AnimationPlaybackControls[]>([]);
  const lastActivity = useRef(Date.now());
  const fastScrollUntil = useRef(0);
  const nextBigAt = useRef(Date.now() + rand(12_000, 25_000));
  const lastFlipAt = useRef(0);
  const pointer = useRef({ x: -9999, y: -9999 });
  const lastLookAt = useRef(0);
  const asleepRef = useRef(false);
  asleepRef.current = asleep;

  const dockX = () => Math.max(EDGE_PAD, window.innerWidth - o.current.size - o.current.dockInset);
  const minX = () => EDGE_PAD;
  const maxX = () => dockX();

  const track = (c: AnimationPlaybackControls) => { playing.current.push(c); return c; };
  const stopAll = () => { playing.current.forEach((c) => c.stop()); playing.current = []; };

  // ---- placement: dock, perch, resize ------------------------------------
  useEffect(() => {
    dead.current = false;
    x.set(dockX());
    const onResize = () => {
      if (busy.current) return;
      const target = o.current.perchX ?? (o.current.canRoam ? Math.min(Math.max(x.get(), minX()), maxX()) : dockX());
      x.set(target);
    };
    window.addEventListener("resize", onResize);
    return () => { dead.current = true; stopAll(); window.removeEventListener("resize", onResize); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Go back to the dock when roaming is switched off; sit on the panel while it is open.
  useEffect(() => {
    if (busy.current) return;
    const target = opts.perchX ?? (opts.canRoam ? null : dockX());
    if (target === null) return;
    setFacing("left");
    track(animate(x, target, { duration: opts.still ? 0 : 0.5, ease: [0.22, 1, 0.36, 1] }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts.perchX, opts.canRoam, opts.still]);

  // ---- activity, cursor, scrolling --------------------------------------
  useEffect(() => {
    let lastScrollY = window.scrollY;
    let lastScrollT = performance.now();
    const touch = () => {
      lastActivity.current = Date.now();
      if (asleepRef.current) setAsleep(false);
    };
    const onPointer = (e: PointerEvent) => {
      touch();
      pointer.current = { x: e.clientX, y: e.clientY };
      const now = performance.now();
      if (now - lastLookAt.current < 120) return;
      lastLookAt.current = now;
      const rect = o.current.rootRef.current?.getBoundingClientRect();
      if (!rect) return;
      const dx = e.clientX - (rect.left + rect.width / 2);
      const dy = e.clientY - (rect.top + rect.height * 0.45);
      const d = Math.hypot(dx, dy) || 1;
      // Quantised so a drifting cursor doesn't re-render Tag on every pixel.
      const q = (v: number) => Math.round(v * 2) / 2;
      const next = { x: q(dx / d), y: q(dy / d) };
      setLook((prev) => (prev.x === next.x && prev.y === next.y ? prev : next));
    };
    const onScroll = () => {
      touch();
      const now = performance.now();
      const dt = Math.max(1, now - lastScrollT);
      const speed = (Math.abs(window.scrollY - lastScrollY) / dt) * 1000;
      lastScrollY = window.scrollY;
      lastScrollT = now;
      if (speed > 1800) fastScrollUntil.current = Date.now() + 900;
    };
    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("pointerdown", touch, { passive: true });
    window.addEventListener("keydown", touch);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", touch);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  // ---- sleep -------------------------------------------------------------
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.hidden || busy.current || o.current.hold) return;
      if (Date.now() - lastActivity.current > SLEEP_AFTER_MS && !asleepRef.current) setAsleep(true);
    }, 5000);
    return () => window.clearInterval(id);
  }, []);

  // ---- the move scheduler -------------------------------------------------
  useEffect(() => {
    let timer = 0;
    const wait = (ms: number) => new Promise<void>((res) => { timer = window.setTimeout(res, ms); });

    const nearCursor = () => {
      const rect = o.current.rootRef.current?.getBoundingClientRect();
      if (!rect) return false;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      return Math.hypot(pointer.current.x - cx, pointer.current.y - cy) < NEAR_CURSOR_PX;
    };
    const blocked = () =>
      document.hidden || busy.current || asleepRef.current || o.current.hold ||
      typingSomewhere() || modalOpen() || Date.now() < fastScrollUntil.current || nearCursor();

    async function hop() {
      busy.current = true;
      setAction("hop");
      await track(animate(y, [0, -16, 0], { duration: 0.45, ease: "easeOut" })).finished.catch(() => {});
      setAction("idle");
      busy.current = false;
    }

    async function walkTo(target: number, speed = 70) {
      const from = x.get();
      if (Math.abs(target - from) < 24) return;
      busy.current = true;
      setFacing(target > from ? "right" : "left");
      setAction(speed > 200 ? "dash" : "walk");
      await track(animate(x, target, { duration: Math.abs(target - from) / speed, ease: "linear" })).finished.catch(() => {});
      setAction("idle");
      busy.current = false;
    }

    async function dash() {
      const from = x.get();
      const target = from > (minX() + maxX()) / 2 ? minX() : maxX();
      if (!o.current.still) track(animate(y, [0, -18, 0, -18, 0], { duration: 0.9, ease: "easeInOut" }));
      await walkTo(target, 480);
    }

    async function somersault() {
      busy.current = true;
      lastFlipAt.current = Date.now();
      setAction("somersault");
      const dir = Math.random() < 0.5 ? 1 : -1;
      track(animate(y, [0, -34, 0], { duration: 0.7, ease: "easeInOut" }));
      track(animate(scaleY, [1, 1, 1, 0.82, 1], { duration: 0.7, times: [0, 0.3, 0.8, 0.9, 1] }));
      await track(animate(rotate, 360 * dir, { duration: 0.7, ease: "easeInOut" })).finished.catch(() => {});
      rotate.set(0);
      setAction("idle");
      busy.current = false;
    }

    async function peek() {
      const from = x.get();
      const left = from < (minX() + maxX()) / 2;
      const hidden = left ? -o.current.size * 0.66 : window.innerWidth - o.current.size * 0.34;
      await walkTo(hidden, 80);
      if (dead.current) return;
      busy.current = true;
      setAction("peek");
      await wait(rand(3000, 5000));
      busy.current = false;
      if (dead.current) return;
      await walkTo(Math.min(Math.max(from, minX()), maxX()), 80);
    }

    async function step() {
      const now = Date.now();
      const r = o.current;
      if (r.canRoam && now >= nextBigAt.current) {
        nextBigAt.current = now + rand(20_000, 45_000);
        const roll = Math.random();
        const flipOk = !r.still && now - lastFlipAt.current > 120_000;
        if (roll < 0.15 && flipOk) return somersault();
        if (roll < 0.28) return dash();
        if (roll < 0.42) return peek();
        const span = maxX() - minX();
        const target = minX() + Math.random() * span;
        return walkTo(target);
      }
      if (!r.still) return hop();
    }

    (async () => {
      while (!dead.current) {
        await wait(rand(7000, 14000));
        if (dead.current) break;
        if (blocked()) continue;
        try { await step(); } catch { busy.current = false; setAction("idle"); }
      }
    })();

    return () => { window.clearTimeout(timer); };
    // The loop reads everything through refs; it only restarts with the component.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- one-shots driven from outside --------------------------------------
  function celebrate() {
    if (asleepRef.current) setAsleep(false);
    lastActivity.current = Date.now();
    setAction("celebrate");
    if (!o.current.still) {
      track(animate(y, [0, -26, 0, -12, 0], { duration: 0.8, ease: "easeOut" }));
    }
    window.setTimeout(() => { if (!dead.current) setAction((a) => (a === "celebrate" ? "idle" : a)); }, 1800);
  }

  /** A small hop in place; used when Tag is opened or catches something. */
  function acknowledge() {
    if (o.current.still) return;
    track(animate(y, [0, -12, 0], { duration: 0.32, ease: "easeOut" }));
  }

  function wake() {
    lastActivity.current = Date.now();
    if (asleepRef.current) setAsleep(false);
  }

  return { x, y, rotate, scaleY, action, facing, asleep, look, celebrate, acknowledge, wake };
}
