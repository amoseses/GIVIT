import { useEffect, useRef, useState } from "react";
import { animate, useMotionValue, type AnimationPlaybackControls } from "framer-motion";

// Tag's state machine: what he does when nobody is asking him anything.
//
// There is no per-frame JavaScript. Every move is a framer-motion tween on a
// transform (x / y / rotate / scaleY) that runs on the compositor; between
// moves a single timeout is pending. Everything pauses while the tab is hidden.

export type BrainAction = "idle" | "walk" | "hop" | "somersault" | "dash" | "peek" | "celebrate" | "dance" | "carried" | "jump" | "throw" | "swing" | "float" | "pop" | "fall";

export type BrainOptions = {
  size: number;
  /** Gap from the right edge to the docked spot (clears the feedback button). */
  dockInset: number;
  /** Walking, dashing and peeking allowed (desktop, motion allowed, not quiet). */
  canRoam: boolean;
  /** Reduced motion: no hops, no flips, nothing that travels. */
  still: boolean;
  /** Flips, dances and bounces allowed in place (motion allowed, not quiet), even where roaming is not (phones). */
  /** Hold position: the panel is open, or a bubble is being read. */
  hold: boolean;
  /** Sit at this x instead of the dock (on the panel's top edge). */
  perchX: number | null;
  /** How far off the bottom the footer or panel is already holding him. */
  floor: () => number;
  /** The element, for reading where Tag is when looking at the cursor. */
  rootRef: React.RefObject<HTMLElement | null>;
};

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const EDGE_PAD = 12;
const SLEEP_AFTER_MS = 5 * 60_000; // watching him should not put him to sleep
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
  // How far a person has carried Tag above the ground. Falls back to 0 on drop.
  const lift = useMotionValue(0);

  const [action, setActionRaw] = useState<BrainAction>("idle");
  const [facing, setFacing] = useState<"left" | "right">("left");
  const [asleep, setAsleep] = useState(false);
  const [look, setLook] = useState({ x: 0, y: 0 });

  const o = useRef(opts);
  o.current = opts;

  const busy = useRef(false);
  const dead = useRef(false);
  const playing = useRef<AnimationPlaybackControls[]>([]);
  const lastActivity = useRef(Date.now());
  // The button he is standing on, if any.
  const ledge = useRef<HTMLElement | null>(null);
  const lastGrappleAt = useRef(Date.now() - 7_000);
  // The gift ribbon he throws: where its far end is, and whether it is out.
  const ribbonX = useMotionValue(0);
  const ribbonY = useMotionValue(0);
  const ribbonOn = useMotionValue(0);
  // Extra height from riding the page while it scrolls.
  const kick = useMotionValue(0);
  // When the page last scrolled: no new tricks start until it has settled.
  const lastScrollAt = useRef(0);
  const nextBigAt = useRef(Date.now() + rand(1_000, 2_200));
  const lastFlipAt = useRef(0);
  const pointer = useRef({ x: -9999, y: -9999 });
  const lastLookAt = useRef(0);
  const pointerMovedAt = useRef(0);
  const asleepRef = useRef(false);
  asleepRef.current = asleep;
  // Picking Tag up cancels whatever he was doing. `epoch` lets a move that was
  // mid-flight notice it was interrupted; `locked` keeps stale moves from
  // changing his pose until he has been put down and has landed.
  const epoch = useRef(0);
  const locked = useRef(false);
  const lastGreetAt = useRef(0);
  // The trip to the top of the screen is the showpiece, so it is rationed.
  const lastClimbAt = useRef(Date.now() - 30_000);
  const lastKeyAt = useRef(0);
  const tiltTimer = useRef(0);
  const greetFnRef = useRef<() => void>(() => {});
  const setAction = (a: BrainAction) => { if (!locked.current) setActionRaw(a); };

  const dockX = () => Math.max(EDGE_PAD, window.innerWidth - o.current.size - o.current.dockInset);
  const minX = () => EDGE_PAD;
  const maxX = () => dockX();

  const track = (c: AnimationPlaybackControls) => { playing.current.push(c); if (playing.current.length > 40) playing.current.splice(0, 20); return c; };
  const stepOff = () => { ledge.current?.classList.remove("tag-ledge"); ledge.current = null; };
  const stepOn = (el: HTMLElement) => { stepOff(); ledge.current = el; el.classList.add("tag-ledge"); };
  const stopAll = () => { playing.current.forEach((c) => c.stop()); playing.current = []; ribbonOn.set(0); stepOff(); };
  // Wait for a move to end. framer-motion never resolves `finished` for an
  // animation that was stopped or replaced (a drag, a celebrate), and waiting
  // on it froze Tag for good, so the clock is the backstop.
  const settle = (c: AnimationPlaybackControls, seconds: number) => {
    track(c);
    return new Promise<void>((resolve) => {
      const timeout = window.setTimeout(resolve, seconds * 1000 + 120);
      void (c as unknown as { finished: Promise<unknown> }).finished.then(() => { window.clearTimeout(timeout); resolve(); });
    });
  };

  // His panel, speech bubble and menu all sit above him, so if one opens while
  // he is up high he drops whatever he was doing and comes straight down.
  useEffect(() => {
    if (!opts.hold || locked.current || (lift.get() < 4 && !ribbonOn.get())) return;
    epoch.current += 1;
    stopAll();
    busy.current = false;
    y.set(0);
    rotate.set(0);
    scaleY.set(1);
    setActionRaw("idle");
    track(animate(lift, 0, { duration: opts.still ? 0 : 0.35, ease: "easeIn" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts.hold]);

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
      pointerMovedAt.current = Date.now();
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
    };
    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("pointerdown", touch, { passive: true });
    const onKey = () => { lastKeyAt.current = Date.now(); touch(); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  // ---- while the page scrolls -----------------------------------------------
  // He strolls along the floor in step with the page, and that is all.
  //
  // He used to bounce on every scroll event and, when standing on a button,
  // re-place himself on it each event. Scroll events arrive in bursts and
  // trail the real (compositor) scrolling, so he visibly jittered against the
  // moving page, which read as the whole page shaking. Now a button he is on
  // is stepped off once, smoothly, as soon as scrolling starts, and nothing
  // he does while scrolling moves him up or down.
  useEffect(() => {
    let lastY = window.scrollY;
    let heading = -1;
    let stopTimer = 0;
    let walking = false;
    const onScroll = () => {
      const dy = Math.max(-140, Math.min(140, window.scrollY - lastY));
      lastY = window.scrollY;
      if (dy) lastScrollAt.current = Date.now();
      if (!dy || locked.current || !o.current.canRoam || o.current.hold) return;
      if (ledge.current) {
        epoch.current += 1;
        stopAll();
        busy.current = false;
        rotate.set(0);
        y.set(0);
        track(animate(lift, 0, { duration: 0.32, ease: "easeIn" }));
        track(animate(scaleY, [1, 0.84, 1.04, 1], { duration: 0.36, delay: 0.3 }));
      }
      kick.set(0);
      if (!busy.current && lift.get() < 4) {
        let next = x.get() + heading * Math.abs(dy) * 0.22;
        if (next <= minX() || next >= maxX()) { heading = -heading; next = Math.min(maxX(), Math.max(minX(), next)); setFacing(heading > 0 ? "right" : "left"); }
        x.set(next);
        if (!walking) {
          walking = true;
          setFacing(heading > 0 ? "right" : "left");
          setAction("walk");
        }
      }
      window.clearTimeout(stopTimer);
      stopTimer = window.setTimeout(() => {
        if (walking && !busy.current) setAction("idle");
        walking = false;
      }, 160);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.clearTimeout(stopTimer); window.removeEventListener("scroll", onScroll); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- sleep -------------------------------------------------------------
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.hidden || busy.current || locked.current || o.current.hold) return;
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
      // A pointer left lying there must not pin him; only one in use does.
      if (!rect || Date.now() - pointerMovedAt.current > 2500) return false;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      return Math.hypot(pointer.current.x - cx, pointer.current.y - cy) < NEAR_CURSOR_PX;
    };
    const greetRef = greetFnRef;
    const blocked = () =>
      document.hidden || busy.current || locked.current || asleepRef.current || o.current.hold ||
      (typingSomewhere() && Date.now() - lastKeyAt.current < 6000) || modalOpen() || nearCursor() ||
      Date.now() - lastScrollAt.current < 900;

    // A small squash on landing: the whole point of every move below.
    const land = (depth = 0.82) => { track(animate(scaleY, [1, depth, 1.05, 1], { duration: 0.32, times: [0, 0.3, 0.65, 1] })); };

    // One timeline for a run of hops, shared by every channel. Height, squash
    // and tilt all key off the same takeoff / apex / landing moments, so the
    // stretch happens as he leaves the ground, the squash exactly as he
    // touches down, and any lean or sway peaks at the top of each hop. Before
    // this each channel had its own length and keyframe count, which is what
    // made his moves look loose and out of step.
    //
    // Rising decelerates and falling accelerates (easeOut up, easeIn down),
    // like a thrown object, instead of easeInOut's float at the apex.
    type HopOpts = { toX?: number; sway?: number; lean?: number; squash?: number };
    function hopFrames(heights: number[], { sway = 0, lean = 0, squash = 0.84 }: HopOpts) {
      const n = heights.length;
      const yv: number[] = [0];
      const yt: number[] = [0];
      const ye: ("easeOut" | "easeIn")[] = [];
      const rv: number[] = [0];
      const sv: number[] = [1];
      const st: number[] = [0];
      heights.forEach((h, i) => {
        const a = i / n;
        const b = (i + 1) / n;
        const d = b - a;
        yv.push(-h, 0);
        yt.push(a + d / 2, b);
        ye.push("easeOut", "easeIn");
        rv.push(sway ? (i % 2 === 0 ? -sway : sway) : lean, 0);
        sv.push(1.07, 1, 1, squash);
        st.push(a + d * 0.14, a + d * 0.5, b - d * 0.1, b);
      });
      return { yv, yt, ye, rv, sv, st };
    }
    async function hops(heights: number[], duration: number, opts: HopOpts = {}) {
      const e = epoch.current;
      const f = hopFrames(heights, opts);
      if (opts.toX != null) track(animate(x, opts.toX, { duration, ease: "linear" }));
      if (opts.sway || opts.lean) track(animate(rotate, f.rv, { duration, times: f.yt, ease: "easeInOut" }));
      track(animate(scaleY, f.sv, { duration, times: f.st }));
      await settle(animate(y, f.yv, { duration, times: f.yt, ease: f.ye }), duration);
      if (e !== epoch.current) return false;
      y.set(0);
      // Recover from the last landing's squash.
      track(animate(scaleY, [opts.squash ?? 0.84, 1.04, 1], { duration: 0.22 }));
      return true;
    }

    // ---- staying out of the way ---------------------------------------------
    // Is anything clickable under where he would stand on the floor at `atX`?
    // Checked at a few points over his body, skipping Tag himself.
    const CONTROL = 'a[href], button, input, select, textarea, summary, label, [role="button"], [role="link"], [role="tab"], [role="checkbox"], [role="switch"], [contenteditable="true"]';
    function hitsControl(px: number, py: number) {
      if (px < 0 || py < 0 || px > window.innerWidth || py > window.innerHeight) return false;
      return document.elementsFromPoint(px, py).some((el) => !el.closest(".givit-buddy") && Boolean(el.closest(CONTROL)));
    }
    function coversControl(atX: number) {
      const s = o.current.size;
      const bottom = window.innerHeight - 12 - o.current.floor();
      return ([[0.2, 0.3], [0.8, 0.3], [0.5, 0.62], [0.5, 0.95]] as const)
        .some(([fx, fy]) => hitsControl(atX + s * fx, bottom - s * fy));
    }
    // The nearest floor spot that covers nothing, or null if there is none
    // (a page whose whole bottom edge is product cards, say).
    function clearSpot(near: number) {
      for (let d = 36; d < window.innerWidth; d += 36) {
        for (const c of [near - d, near + d]) {
          if (c >= minX() && c <= maxX() && !coversControl(c)) return c;
        }
      }
      return null;
    }
    // Resting on top of a button or link, or on the page being scrolled under
    // him, is the one thing he is never allowed to do: he steps aside. Runs
    // even while a cursor is near (that would otherwise pin him in place
    // exactly where someone is trying to click).
    async function yieldIfCovering() {
      const r = o.current;
      if (document.hidden || busy.current || locked.current || r.hold || !r.canRoam || modalOpen()) return false;
      if (lift.get() >= 4 || ledge.current) return false;
      if (!coversControl(x.get())) return false;
      const spot = clearSpot(x.get());
      if (spot != null) {
        await walkTo(spot, 160);
        return true;
      }
      // Nowhere on the floor is clear. Then he only moves when someone is
      // actually reaching for what is under him: a quick shuffle away from
      // the cursor, far enough to uncover it.
      if (!nearCursor()) return false;
      const away = pointer.current.x < x.get() + r.size / 2 ? 1 : -1;
      let target = x.get() + away * r.size * 1.8;
      if (target < minX() || target > maxX()) target = x.get() - away * r.size * 1.8;
      target = Math.min(maxX(), Math.max(minX(), target));
      if (Math.abs(target - x.get()) < 8) return false;
      await walkTo(target, 280);
      return true;
    }
    // A cursor heading for something under him gets an answer within half a
    // second, not at his next scheduled move.
    const yieldTimer = window.setInterval(() => {
      if (busy.current || !nearCursor()) return;
      void yieldIfCovering().catch(() => { busy.current = false; });
    }, 450);

    // Three bounces, getting smaller.
    async function bounce() {
      busy.current = true;
      const e = epoch.current;
      setAction("hop");
      if (!(await hops([26, 16, 8], 1, { squash: 0.86 }))) return;
      if (e !== epoch.current) return;
      setAction("idle");
      busy.current = false;
    }

    // A little wiggle with hops, arms up.
    async function dance() {
      busy.current = true;
      const e = epoch.current;
      setAction("dance");
      // Four beats; each beat is one hop with one sway, so they land together.
      track(animate(x, somewhereElse(90, 200), { duration: 1.44, ease: "easeInOut" }));
      if (!(await hops([12, 12, 12, 9], 1.44, { sway: 10, squash: 0.9 }))) return;
      rotate.set(0);
      setAction("idle");
      busy.current = false;
    }

    // A quick hello when the cursor arrives.
    async function greet() {
      busy.current = true;
      const e = epoch.current;
      track(animate(rotate, [0, -9, 8, -4, 0], { duration: 0.55, ease: "easeInOut" }));
      await settle(animate(y, [0, -10, 0], { duration: 0.4, ease: "easeOut" }), 0.4);
      if (e !== epoch.current) return;
      rotate.set(0);
      busy.current = false;
    }

    // Big springy jumps that carry him across the page, two or three in a row.
    async function leap() {
      const span = maxX() - minX();
      let target = minX() + Math.random() * span;
      // Make it worth watching: at least a good stride away.
      if (Math.abs(target - x.get()) < 180) target = x.get() > minX() + span / 2 ? Math.max(minX(), x.get() - 320) : Math.min(maxX(), x.get() + 320);
      const distance = target - x.get();
      if (Math.abs(distance) < 60) return bounce();
      busy.current = true;
      const e = epoch.current;
      setFacing(distance > 0 ? "right" : "left");
      const jumps = Math.min(3, Math.max(2, Math.round(Math.abs(distance) / 160)));
      const from = x.get();
      for (let i = 1; i <= jumps; i++) {
        setAction("hop");
        if (!(await hops([rand(55, 100)], 0.58, { toX: from + (distance * i) / jumps, lean: distance > 0 ? 12 : -12, squash: 0.8 }))) return;
        if (dead.current) return;
        await wait(110);
        if (e !== epoch.current || dead.current) return;
      }
      rotate.set(0);
      setAction("idle");
      busy.current = false;
    }

    // Run up, flop onto his belly, skid across the floor, spring back up.
    async function bellySlide() {
      const from = x.get();
      const dir = from > (minX() + maxX()) / 2 ? -1 : 1;
      const target = Math.min(maxX(), Math.max(minX(), from + dir * rand(240, 440)));
      if (Math.abs(target - from) < 140) return leap();
      busy.current = true;
      const e = epoch.current;
      const low = o.current.size * 0.22;
      setFacing(dir > 0 ? "right" : "left");
      setAction("dash");
      await settle(animate(x, from + dir * 56, { duration: 0.3, ease: "easeIn" }), 0.3);
      if (e !== epoch.current) return;
      setAction("somersault");
      track(animate(rotate, 84 * dir, { duration: 0.24, ease: "easeOut" }));
      track(animate(y, [0, -20, low], { duration: 0.3, ease: "easeInOut" }));
      await settle(animate(x, target, { duration: 1, ease: [0.15, 0.75, 0.3, 1] }), 1);
      if (e !== epoch.current) return;
      await wait(380);
      if (e !== epoch.current) return;
      track(animate(rotate, 0, { type: "spring", stiffness: 230, damping: 13 }));
      await settle(animate(y, [low, -24, 0], { duration: 0.45, ease: "easeOut" }), 0.45);
      if (e !== epoch.current) return;
      land();
      setAction("idle");
      busy.current = false;
    }

    // Reasons to cut a trip short and get back to the floor.
    const footerShowing = () => (document.querySelector("footer")?.getBoundingClientRect().top ?? Infinity) < window.innerHeight;
    const shouldComeDown = () =>
      o.current.hold || modalOpen() ||
      (typingSomewhere() && Date.now() - lastKeyAt.current < 6000);

    // Dive back to the floor, turning over on the way, and bounce.
    async function dive(e: number) {
      const h = lift.get();
      const t = Math.min(0.85, 0.28 + Math.sqrt(Math.max(0, h)) / 40);
      setAction("somersault");
      track(animate(rotate, 360 * (Math.random() < 0.5 ? 1 : -1), { duration: t, ease: "easeIn" }));
      await settle(animate(lift, 0, { duration: t, ease: "easeIn" }), t);
      if (e !== epoch.current) return;
      lift.set(0);
      rotate.set(0);
      land(0.65);
      await settle(animate(y, [0, -20, 0, -6, 0], { duration: 0.5, ease: "easeOut" }), 0.5);
      if (e !== epoch.current) return;
      setAction("idle");
      busy.current = false;
    }

    // Hop up the side of the screen, stroll along the top, flip, dive down.
    async function climb() {
      const top = window.innerHeight - 12 - o.current.size * 1.09 - 130;
      if (top < 220 || footerShowing()) return leap();
      lastClimbAt.current = Date.now();
      const e = epoch.current;
      const goRight = x.get() > (minX() + maxX()) / 2;
      await walkTo(goRight ? maxX() : minX(), 170);
      if (e !== epoch.current || dead.current) return;
      busy.current = true;
      for (let i = 1; i <= 3; i++) {
        if (shouldComeDown()) return dive(e);
        setAction("hop");
        track(animate(scaleY, [0.8, 1.12, 1, 1, 0.86], { duration: 0.48, times: [0, 0.14, 0.5, 0.9, 1] }));
        track(animate(y, [0, -26, 0], { duration: 0.48, times: [0, 0.5, 1], ease: ["easeOut", "easeIn"] }));
        await settle(animate(lift, (top * i) / 3, { duration: 0.48, ease: "easeOut" }), 0.48);
        if (e !== epoch.current || dead.current) return;
        await wait(160);
        if (e !== epoch.current || dead.current) return;
      }
      // Along the top: walk, a couple of hops, walk on.
      const dir = goRight ? -1 : 1;
      const far = Math.min(maxX(), Math.max(minX(), x.get() + dir * rand(0.45, 0.75) * (maxX() - minX())));
      const mid = (x.get() + far) / 2;
      setFacing(dir > 0 ? "right" : "left");
      for (const [leg, target] of [mid, far].entries()) {
        if (shouldComeDown()) return dive(e);
        setAction("walk");
        const seconds = Math.min(5, Math.abs(target - x.get()) / 130);
        const bob = track(animate(y, [0, -5, 0], { duration: 0.36, repeat: Infinity, ease: "easeOut" }));
        await settle(animate(x, target, { duration: seconds, ease: "linear" }), seconds);
        bob.stop();
        if (e !== epoch.current || dead.current) return;
        y.set(0);
        if (leg === 0) {
          setAction("hop");
          await settle(animate(y, [0, -30, 0, -22, 0], { duration: 0.75, ease: "easeInOut" }), 0.75);
          if (e !== epoch.current || dead.current) return;
        }
      }
      return dive(e);
    }

    const maxLift = () => Math.max(0, window.innerHeight - 12 - o.current.size * 1.09 - 110);
    const handY = () => window.innerHeight - 12 - o.current.floor() - lift.get() - o.current.size * 0.6;

    // Drift home under a parachute.
    async function parachute(e: number) {
      const h = lift.get();
      if (h < 90) return dive(e);
      const t = Math.min(2.4, 0.9 + h / 340);
      const from = x.get();
      const keep = (v: number) => Math.min(maxX(), Math.max(minX(), v));
      setAction("float");
      track(animate(rotate, [0, 11, -11, 8, -6, 0], { duration: t, ease: "easeInOut" }));
      track(animate(x, [from, keep(from + 46), keep(from - 34), keep(from + 18)], { duration: t, ease: "easeInOut" }));
      await settle(animate(lift, 0, { duration: t, ease: "linear" }), t);
      if (e !== epoch.current) return;
      lift.set(0);
      rotate.set(0);
      land(0.7);
      setAction("idle");
      busy.current = false;
    }

    // Lob a gift ribbon up, catch hold of it, get reeled in and swing.
    async function grapple(throws = 1) {
      if (window.innerHeight < 420 || footerShowing()) return leap();
      lastGrappleAt.current = Date.now();
      busy.current = true;
      const e = epoch.current;
      const gone = () => e !== epoch.current || dead.current;
      const s = o.current.size;
      for (let i = 0; i < throws; i++) {
        const target = somewhereElse(220, 460);
        const dir = target > x.get() ? 1 : -1;
        const anchorY = window.innerHeight * rand(0.2, 0.42);
        setFacing(dir > 0 ? "right" : "left");
        setAction("throw");
        ribbonX.set(x.get() + s / 2);
        ribbonY.set(handY());
        ribbonOn.set(1);
        track(animate(scaleY, [1, 0.78, 1.1, 1], { duration: 0.44 }));
        track(animate(ribbonX, target + s / 2 + dir * 26, { duration: 0.34, ease: "easeOut" }));
        await settle(animate(ribbonY, anchorY, { duration: 0.34, ease: "easeOut" }), 0.34);
        if (gone()) return;
        await wait(170);
        if (gone()) return;
        setAction("swing");
        const high = Math.min(maxLift(), Math.max(60, window.innerHeight - 12 - o.current.floor() - anchorY - s * 1.5));
        track(animate(rotate, [0, 40 * dir, -10 * dir, 0], { duration: 0.66, ease: "easeInOut" }));
        track(animate(x, target, { duration: 0.6, ease: [0.55, 0, 0.3, 1] }));
        await settle(animate(lift, high, { duration: 0.6, ease: [0.6, 0, 0.3, 1] }), 0.6);
        if (gone()) return;
        const swung = (v: number) => Math.min(maxX(), Math.max(minX(), v));
        track(animate(rotate, [0, -24 * dir, 17 * dir, -8 * dir, 0], { duration: 0.95, ease: "easeInOut" }));
        await settle(animate(x, [target, swung(target + 44 * dir), swung(target - 24 * dir), target], { duration: 0.95, ease: "easeInOut" }), 0.95);
        if (gone()) return;
        ribbonOn.set(0);
      }
      return Math.random() < 0.55 ? parachute(e) : dive(e);
    }

    // Anything on screen he could stand on: real buttons with room above them
    // that nothing else is covering.
    function findLedges() {
      const need = o.current.size * 1.2;
      return Array.from(document.querySelectorAll<HTMLElement>("main button, main a[href]")).filter((el) => {
        const r = el.getBoundingClientRect();
        if (r.width < 60 || r.width > 460 || r.height < 24 || r.height > 90) return false;
        if (r.top < need || r.bottom > window.innerHeight - 8 || r.left < 0 || r.right > window.innerWidth) return false;
        if (window.innerHeight - 15 - r.top - o.current.floor() < 12) return false;
        const css = getComputedStyle(el);
        const solid = el.tagName === "BUTTON" || (parseFloat(css.borderTopLeftRadius) >= 6 && (css.backgroundColor !== "rgba(0, 0, 0, 0)" || css.backgroundImage !== "none" || parseFloat(css.borderTopWidth) > 0));
        if (!solid) return false;
        const seen = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (!seen || !(el === seen || el.contains(seen))) return false;
        // Where he would stand must not be covering another control.
        const s = o.current.size;
        const cx = r.left + r.width / 2;
        return !hitsControl(cx, r.top - s * 0.45) && !hitsControl(cx - s * 0.3, r.top - s * 0.2) && !hitsControl(cx + s * 0.3, r.top - s * 0.2);
      });
    }

    // One arcing jump to a spot at a given height.
    async function jumpTo(targetX: number, targetLift: number) {
      const fromLift = lift.get();
      const dir = targetX > x.get() ? 1 : -1;
      const peak = Math.min(maxLift() + 40, Math.max(fromLift, targetLift) + 70);
      setFacing(dir > 0 ? "right" : "left");
      setAction("jump");
      track(animate(scaleY, [0.8, 1.12, 1, 1], { duration: 0.62, times: [0, 0.14, 0.5, 1] }));
      track(animate(x, targetX, { duration: 0.62, ease: "linear" }));
      track(animate(rotate, [0, 16 * dir, 0], { duration: 0.62, ease: "easeInOut" }));
      await settle(animate(lift, [fromLift, peak, targetLift], { duration: 0.62, times: [0, 0.55, 1], ease: ["easeOut", "easeIn"] }), 0.62);
    }

    // Hop from button to button, squashing each one as he lands.
    async function buttonHop() {
      const found = findLedges().sort(() => Math.random() - 0.5);
      if (!found.length) return leap();
      busy.current = true;
      const e = epoch.current;
      const gone = () => e !== epoch.current || dead.current;
      for (const el of found.slice(0, 2 + Math.floor(Math.random() * 3))) {
        if (shouldComeDown()) break;
        const r = el.getBoundingClientRect();
        const s = o.current.size;
        const far = Math.max(minX(), window.innerWidth - s - EDGE_PAD);
        const keep = (v: number) => Math.min(far, Math.max(minX(), v));
        const spot = keep(r.left + rand(0, Math.max(0, r.width - s)) - (r.width < s ? (s - r.width) / 2 : 0));
        const height = window.innerHeight - 15 - r.top - o.current.floor();
        if (height < 12 || !el.isConnected) continue;
        stepOff();
        await jumpTo(spot, height);
        if (gone()) return;
        stepOn(el);
        land(0.68);
        setAction("idle");
        await wait(rand(500, 1100));
        if (gone()) return;
        // Wide enough to stroll along.
        const end = keep(spot - r.left > r.width / 2 ? r.left : r.right - s);
        if (r.width > s * 2 && ledge.current === el) {
          setFacing(end > x.get() ? "right" : "left");
          setAction("walk");
          const seconds = Math.min(2.2, Math.abs(end - x.get()) / 100);
          await settle(animate(x, end, { duration: seconds, ease: "linear" }), seconds);
          if (gone()) return;
          setAction("idle");
          await wait(300);
          if (gone()) return;
        }
        // Someone is reaching for something: get out of the way.
        if (nearCursor()) break;
      }
      stepOff();
      return dive(e);
    }

    // The lid flies off and he bursts into confetti, then puts himself together.
    async function pop() {
      busy.current = true;
      const e = epoch.current;
      await settle(animate(scaleY, [1, 0.7], { duration: 0.22, ease: "easeOut" }), 0.22);
      if (e !== epoch.current) return;
      setAction("pop");
      track(animate(scaleY, [0.7, 1.16, 0.94, 1], { duration: 0.6 }));
      await settle(animate(y, [0, -44, 0, -10, 0], { duration: 1.15, ease: "easeOut" }), 1.15);
      if (e !== epoch.current) return;
      setAction("idle");
      busy.current = false;
    }

    // A box can roll: corner over corner across the floor.
    async function tumble() {
      const from = x.get();
      const target = somewhereElse(120, 260);
      const rolls = Math.max(2, Math.min(5, Math.round(Math.abs(target - from) / 55)));
      const dir = target > from ? 1 : -1;
      busy.current = true;
      const e = epoch.current;
      setFacing(dir > 0 ? "right" : "left");
      setAction("somersault");
      for (let i = 1; i <= rolls; i++) {
        track(animate(x, from + ((target - from) * i) / rolls, { duration: 0.26, ease: "linear" }));
        track(animate(y, [0, -15, 0], { duration: 0.26, times: [0, 0.5, 1], ease: ["easeOut", "easeIn"] }));
        await settle(animate(rotate, 90 * i * dir, { duration: 0.26, ease: "easeInOut" }), 0.26);
        if (e !== epoch.current) return;
      }
      // Right himself with a wobble, turning whichever way is shorter.
      const over = (rolls * 90) % 360;
      rotate.set(over * dir);
      await settle(animate(rotate, (over > 180 ? 360 : 0) * dir, { type: "spring", stiffness: 210, damping: 13 }), 0.5);
      if (e !== epoch.current) return;
      rotate.set(0);
      land();
      setAction("idle");
      busy.current = false;
    }

    async function walkTo(target: number, speed = 70) {
      const from = x.get();
      if (Math.abs(target - from) < 24) return;
      busy.current = true;
      const e = epoch.current;
      setFacing(target > from ? "right" : "left");
      setAction(speed > 200 ? "dash" : "walk");
      // A little skip in his step while he walks.
      const bob = speed <= 200 && !o.current.still ? track(animate(y, [0, -5, 0], { duration: 0.36, repeat: Infinity, ease: "easeOut" })) : null;
      await settle(animate(x, target, { duration: Math.abs(target - from) / speed, ease: "linear" }), Math.abs(target - from) / speed);
      if (e !== epoch.current) return;
      bob?.stop();
      y.set(0);
      setAction("idle");
      busy.current = false;
    }

    async function dash() {
      const from = x.get();
      const target = from > (minX() + maxX()) / 2 ? minX() : maxX();
      const seconds = Math.abs(target - from) / 480;
      const strides = Math.max(2, Math.round(seconds / 0.3));
      if (!o.current.still) {
        const f = hopFrames(Array(strides).fill(16), {});
        track(animate(y, f.yv, { duration: seconds, times: f.yt, ease: f.ye }));
      }
      await walkTo(target, 480);
    }

    // A jumping flip: crouch, spring across, turn over, land with a squash.
    // Now and then a double.
    async function somersault() {
      busy.current = true;
      const e = epoch.current;
      lastFlipAt.current = Date.now();
      setAction("somersault");
      const dir = Math.random() < 0.5 ? 1 : -1;
      const double = Math.random() < 0.25;
      const t = double ? 1.05 : 0.75;
      const target = somewhereElse(110, 240);
      setFacing(target > x.get() ? "right" : "left");
      await settle(animate(scaleY, [1, 0.76], { duration: 0.14, ease: "easeOut" }), 0.14);
      if (e !== epoch.current) return;
      track(animate(x, target, { duration: t, ease: "linear" }));
      track(animate(y, [0, double ? -110 : -80, 0], { duration: t, times: [0, 0.5, 1], ease: ["easeOut", "easeIn"] }));
      track(animate(scaleY, [0.76, 1.12, 1, 1, 0.8], { duration: t, times: [0, 0.14, 0.5, 0.9, 1] }));
      await settle(animate(rotate, 360 * dir * (double ? 2 : 1), { duration: t, ease: "easeInOut" }), t);
      if (e !== epoch.current) return;
      rotate.set(0);
      track(animate(scaleY, [0.8, 1.04, 1], { duration: 0.22 }));
      setAction("idle");
      busy.current = false;
    }

    // A cartwheel that carries him sideways across the page.
    async function cartwheel() {
      const from = x.get();
      const mid = (minX() + maxX()) / 2;
      const dir = from > mid ? -1 : 1;
      const target = Math.min(maxX(), Math.max(minX(), from + dir * rand(140, 260)));
      if (Math.abs(target - from) < 60) return somersault();
      busy.current = true;
      const e = epoch.current;
      lastFlipAt.current = Date.now();
      setFacing(dir > 0 ? "right" : "left");
      setAction("somersault");
      track(animate(x, target, { duration: 1, ease: "easeInOut" }));
      track(animate(y, [0, -34, 0], { duration: 1, times: [0, 0.5, 1], ease: ["easeOut", "easeIn"] }));
      await settle(animate(rotate, 360 * dir, { duration: 1, ease: "easeInOut" }), 1);
      if (e !== epoch.current) return;
      rotate.set(0);
      land();
      setAction("idle");
      busy.current = false;
    }

    async function peek() {
      const e = epoch.current;
      const from = x.get();
      const left = from < (minX() + maxX()) / 2;
      const hidden = left ? -o.current.size * 0.66 : window.innerWidth - o.current.size * 0.34;
      await walkTo(hidden, 80);
      if (dead.current || e !== epoch.current) return;
      busy.current = true;
      setAction("peek");
      await wait(rand(3000, 5000));
      if (dead.current || e !== epoch.current) return;
      busy.current = false;
      await walkTo(Math.min(Math.max(from, minX()), maxX()), 80);
    }

    // A new spot a fair way off, more often towards the side with more room.
    const somewhereElse = (near: number, far: number) => {
      const from = x.get();
      const left = Math.max(0, from - minX());
      const right = Math.max(0, maxX() - from);
      const dir = Math.random() < right / Math.max(1, left + right) ? 1 : -1;
      return Math.min(maxX(), Math.max(minX(), from + dir * rand(near, far)));
    };

    // His everyday way of getting about: a run of little hops.
    async function skip() {
      const from = x.get();
      const distance = somewhereElse(130, 380) - from;
      const jumps = Math.max(2, Math.min(5, Math.round(Math.abs(distance) / 75)));
      busy.current = true;
      const e = epoch.current;
      setFacing(distance > 0 ? "right" : "left");
      for (let i = 1; i <= jumps; i++) {
        setAction("hop");
        if (!(await hops([22], 0.36, { toX: from + (distance * i) / jumps, squash: 0.86 }))) return;
        if (dead.current) return;
      }
      setAction("idle");
      busy.current = false;
    }

    async function step() {
      const now = Date.now();
      const r = o.current;
      // Reduced motion: he stays where he is.
      if (!r.canRoam) return;
      if (now < nextBigAt.current) {
        const roll = Math.random();
        if (roll < 0.45) return skip();
        if (roll < 0.7) return tumble();
        return walkTo(somewhereElse(120, 340), 100);
      }

      nextBigAt.current = now + rand(3_200, 6_800);
      if (now - lastGrappleAt.current > 18_000) return grapple(Math.random() < 0.3 ? 2 : 1);
      if (now - lastClimbAt.current > 60_000 && Math.random() < 0.3) return climb();
      const roll = Math.random();
      const flipOk = now - lastFlipAt.current > 8_000;
      if (roll < 0.30) return buttonHop();
      if (roll < 0.42) return leap();
      if (roll < 0.54) return bellySlide();
      if (roll < 0.66) return pop();
      if (roll < 0.76 && flipOk) return somersault();
      if (roll < 0.85 && flipOk) return cartwheel();
      if (roll < 0.91) return dash();
      if (roll < 0.95) return peek();
      return dance();
    }

    greetRef.current = () => {
      if (blocked() || o.current.still) return;
      void greet();
    };

    (async () => {
      while (!dead.current) {
        await wait(rand(1_000, 2_300));
        if (dead.current) break;
        try { if (await yieldIfCovering()) continue; } catch { busy.current = false; }
        if (blocked()) continue;
        try {
          await step();
          // Wherever the move ended, do not stay parked over something clickable.
          if (!dead.current) await yieldIfCovering();
        } catch { busy.current = false; setAction("idle"); }
      }
    })();

    return () => { window.clearTimeout(timer); window.clearInterval(yieldTimer); };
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
    window.setTimeout(() => { if (!dead.current) setActionRaw((a) => (a === "celebrate" ? "idle" : a)); }, 1800);
  }

  /** A new page: let go of whatever he was on and hop in. */
  function arrive() {
    if (locked.current || o.current.still || o.current.hold) return;
    epoch.current += 1;
    stopAll();
    busy.current = false;
    rotate.set(0);
    scaleY.set(1);
    kick.set(0);
    setActionRaw("idle");
    track(animate(lift, 0, { duration: 0.35, ease: "easeIn" }));
    track(animate(y, [0, -46, 0, -12, 0], { duration: 0.8, ease: "easeOut" }));
  }

  /** A small hop in place; used when Tag is opened or catches something. */
  function acknowledge() {
    if (o.current.still) return;
    track(animate(y, [0, -12, 0], { duration: 0.32, ease: "easeOut" }));
  }

  /** Cursor arrives: wake him if he was asleep, otherwise say hello (not more than every 6s). */
  function wake() {
    lastActivity.current = Date.now();
    if (asleepRef.current) { setAsleep(false); return; }
    if (Date.now() - lastGreetAt.current < 6000) return;
    lastGreetAt.current = Date.now();
    greetFnRef.current();
  }

  // ---- being picked up -----------------------------------------------------
  /** Someone has hold of him: drop whatever he was doing. */
  const grabOrigin = useRef({ px: 0, py: 0, x0: 0, l0: 0 });
  function grab(pointerX: number, pointerY: number) {
    epoch.current += 1;
    // Remember where he was and where the pointer was, so he moves with the
    // pointer from there instead of jumping to sit under it.
    grabOrigin.current = { px: pointerX, py: pointerY, x0: x.get(), l0: lift.get() };
    locked.current = true;
    stopAll();
    window.clearTimeout(tiltTimer.current);
    busy.current = true;
    y.set(0);
    scaleY.set(1);
    rotate.set(0);
    lastActivity.current = Date.now();
    if (asleepRef.current) setAsleep(false);
    setActionRaw("carried");
  }

  /** Follow the pointer; he dangles and swings a little with the movement. */
  function carry(clientX: number, clientY: number) {
    const s = o.current.size;
    const h = s * 1.09;
    const g = grabOrigin.current;
    const nx = Math.min(Math.max(g.x0 + (clientX - g.px), EDGE_PAD), window.innerWidth - s - EDGE_PAD);
    const maxLift = Math.max(0, window.innerHeight - 12 - h - 120);
    const nl = Math.min(Math.max(g.l0 + (g.py - clientY), 0), maxLift);
    const dx = nx - x.get();
    if (Math.abs(dx) > 0.5) setFacing(dx > 0 ? "right" : "left");
    x.set(nx);
    lift.set(nl);
    rotate.set(Math.max(-16, Math.min(16, dx * 1.1)));
    window.clearTimeout(tiltTimer.current);
    tiltTimer.current = window.setTimeout(() => {
      track(animate(rotate, 0, { type: "spring", stiffness: 160, damping: 9 }));
    }, 90);
  }

  /** Let go: he falls, bounces, and (from high up) turns over on the way down. */
  async function release() {
    window.clearTimeout(tiltTimer.current);
    const e = epoch.current;
    const still = o.current.still;
    const h = lift.get();
    const fall = still || h < 4 ? 0 : Math.min(0.85, 0.2 + Math.sqrt(h) / 36);
    // Keep him clear of the feedback button in the corner.
    if (x.get() > maxX()) track(animate(x, maxX(), { duration: Math.max(0.2, fall), ease: "easeOut" }));
    if (!still && h > 150) {
      track(animate(rotate, 360 * (Math.random() < 0.5 ? 1 : -1), { duration: fall, ease: "easeIn" }));
    } else {
      track(animate(rotate, 0, { type: "spring", stiffness: 200, damping: 12 }));
    }
    await settle(animate(lift, 0, { duration: fall, ease: "easeIn" }), fall);
    if (e !== epoch.current) return;
    rotate.set(0);
    if (!still && h >= 4) {
      track(animate(scaleY, [1, 0.62, 1.1, 0.92, 1], { duration: 0.5, times: [0, 0.2, 0.5, 0.75, 1] }));
      await settle(animate(y, [0, -Math.min(34, 8 + h * 0.1), 0, -6, 0], { duration: 0.6, ease: "easeOut" }), 0.6);
      if (e !== epoch.current) return;
    }
    locked.current = false;
    lastActivity.current = Date.now();
    setActionRaw("idle");
    busy.current = false;
    // Whatever stunt he does next, it starts from where he was put down.
    nextBigAt.current = Date.now() + rand(6_000, 12_000);
  }

  return { x, y, rotate, scaleY, lift, kick, ribbonX, ribbonY, ribbonOn, arrive, grab, carry, release, action, facing, asleep, look, celebrate, acknowledge, wake };
}
