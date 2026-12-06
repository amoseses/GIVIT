import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { Minus, Pause, Play, Plus, RotateCcw, UserRound } from "lucide-react";

import { PersonPortrait } from "@/components/personalization/person-portrait";
import { RibbonBow } from "@/components/ui/givit-glyphs";
import { useAuth } from "@/lib/auth/use-auth";
import { RECIPIENT_PHOTOS_CHANGED_EVENT, recipientPhotoUrl } from "@/lib/recipient-photos";
import { RECIPIENTS_CHANGED_EVENT, getGiftRecipients } from "@/lib/supabase/db";
import { initials } from "@/lib/utils";

type GraphPerson = { id: string; name: string; relationship: string; interests: string[]; photoUrl: string | null };
type Vec3 = { x: number; y: number; z: number };

const MAX_PEOPLE = 12;

// Shown to signed-out visitors so the model isn't a blank space: clearly
// labelled as an example, with made-up people, and nothing is saved.
const EXAMPLE_PEOPLE: GraphPerson[] = [
  { id: "example-1", name: "Maya", relationship: "Sister", interests: ["ceramics", "trail running", "oat lattes"], photoUrl: null },
  { id: "example-2", name: "Dad", relationship: "Father", interests: ["fly fishing", "jazz records"], photoUrl: null },
  { id: "example-3", name: "Priya", relationship: "Best friend", interests: ["film cameras", "houseplants", "ramen", "poetry"], photoUrl: null },
  { id: "example-4", name: "Jordan", relationship: "Partner", interests: ["cycling", "espresso", "sci-fi"], photoUrl: null },
  { id: "example-5", name: "Nana", relationship: "Grandmother", interests: ["gardening", "crosswords"], photoUrl: null },
  { id: "example-6", name: "Sam", relationship: "Coworker", interests: ["board games"], photoUrl: null },
];
const BG = "#0b0b0e";
const EMBER: [number, number, number] = [229, 89, 63];
const CORAL: [number, number, number] = [255, 47, 135];
const FOCAL = 3.4;

// Deterministic RNG so the brain is the same brain on every render.
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// How "ridged" the cortex is in a given direction: 0 in the bottom of a
// groove (sulcus), 1 on the crown of a fold (gyrus). Three warped sine
// fields summed -- cheap, and winding enough to read as folds, not stripes.
function foldAt(d: Vec3) {
  const n =
    Math.sin(8 * d.x + 3 * Math.sin(6 * d.y)) +
    Math.sin(9 * d.y + 3 * Math.sin(7 * d.z)) +
    Math.sin(8 * d.z + 3 * Math.sin(6 * d.x));
  return Math.min(1, (Math.abs(n) / 3) * 2.2);
}

// Maps a direction on the unit sphere to a point on the cerebrum's
// surface. x = left/right, y = up, z = front (+) to back (-).
function cortexPoint(d: Vec3): Vec3 {
  const fold = foldAt(d);
  const r = 1 + 0.04 * (fold - 0.45);
  const side = d.x >= 0 ? 1 : -1;
  // Two hemispheres: slightly narrower at the frontal pole, a temporal
  // bulge low on each side, and a real gap down the middle.
  let x = d.x * 0.8 * r;
  x *= 1 - 0.12 * Math.max(0, d.z);
  x *= 1 + 0.1 * Math.exp(-Math.pow((d.y + 0.25) / 0.3, 2)) * (1 - Math.abs(d.z) * 0.5);
  x += side * 0.035;
  let y = d.y * 0.7 * r;
  // The longitudinal fissure: the top surface dips toward the midline.
  y -= 0.11 * Math.exp(-Math.pow(d.x / 0.1, 2)) * Math.max(0, d.y);
  // The underside is flattened, not a full sphere.
  if (y < -0.3) y = -0.3 + (y + 0.3) * 0.45;
  // Temporal lobes: the underside drops lower toward the front on each
  // side, which is what gives a brain its profile -- without it the
  // silhouette from the side is just a dome.
  if (d.y < 0) y -= 0.2 * Math.exp(-Math.pow((d.z - 0.18) / 0.36, 2)) * Math.min(1, Math.abs(d.x) * 2.4) * -d.y;
  // The back of the head (occipital pole) sits a little lower than the front.
  y -= 0.05 * Math.max(0, -d.z);
  const z = d.z * 1.05 * r;
  return { x, y, z };
}

type BrainPoint = Vec3 & { bright: number; tone: number; size: number };

function buildBrain(): BrainPoint[] {
  const rand = mulberry32(20261116);
  const points: BrainPoint[] = [];
  // Cerebrum: an even (Fibonacci) spread of directions, jittered a little.
  const n = 4200;
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const yy = 1 - (i / (n - 1)) * 2;
    const rad = Math.sqrt(1 - yy * yy);
    const theta = golden * i + (rand() - 0.5) * 0.3;
    const d = { x: Math.cos(theta) * rad, y: yy, z: Math.sin(theta) * rad };
    const p = cortexPoint(d);
    const fold = foldAt(d);
    // Squared, so grooves fall away to near-black and the folds stand out.
    points.push({ ...p, bright: 0.06 + 0.94 * fold * fold, tone: (d.y + 1) / 2, size: 1 + fold * 1.1 });
  }
  // Cerebellum: a smaller, finely striated lobe tucked under the back.
  for (let i = 0; i < 520; i++) {
    const u = rand() * 2 - 1;
    const th = rand() * Math.PI * 2;
    const rad = Math.sqrt(1 - u * u);
    const y = -0.5 + u * 0.24;
    points.push({
      x: Math.cos(th) * rad * 0.44,
      y,
      z: -0.6 + Math.sin(th) * rad * 0.3,
      bright: 0.25 + 0.6 * Math.abs(Math.sin(y * 46)),
      tone: 0.15,
      size: 1,
    });
  }
  // Brain stem: a short taper running down and slightly forward.
  for (let i = 0; i < 70; i++) {
    const t = rand();
    const th = rand() * Math.PI * 2;
    const w = 0.11 - t * 0.05;
    points.push({ x: Math.cos(th) * w, y: -0.5 - t * 0.5, z: -0.38 + t * 0.1 + Math.sin(th) * w, bright: 0.4, tone: 0.05, size: 0.9 });
  }
  return points;
}

function fibonacciDirection(i: number, n: number): Vec3 {
  // Kept away from the very top and bottom so nobody hides behind the
  // stem or sits dead centre above the fissure.
  const t = n === 1 ? 0.5 : i / (n - 1);
  const y = 0.62 - t * 1.1;
  const rad = Math.sqrt(Math.max(0, 1 - y * y));
  const theta = Math.PI * (3 - Math.sqrt(5)) * i + 0.6;
  return { x: Math.cos(theta) * rad, y, z: Math.sin(theta) * rad };
}

// ---- neurons and electrodes ----------------------------------------------
// Each neuron is a soma with a branching dendrite arbor, one long axon that
// arcs through the brain to another neuron and ends in small boutons.
// Everything is built once, in brain space, and projected every frame.
type Neuron = { soma: Vec3; dendrites: Vec3[][]; axon: Vec3[]; boutons: Vec3[][]; target: number };
type Electrode = { neuron: number; path: Vec3[]; pad: Vec3; wire: Vec3[] };

const vadd = (a: Vec3, b: Vec3, k = 1): Vec3 => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k });
const vunit = (a: Vec3): Vec3 => {
  const l = Math.hypot(a.x, a.y, a.z) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};
const vdist = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

function buildNeurons(count: number): { neurons: Neuron[]; electrodes: Electrode[] } {
  const rand = mulberry32(7741);
  const randDir = (): Vec3 => {
    const u = rand() * 2 - 1;
    const th = rand() * Math.PI * 2;
    const r = Math.sqrt(1 - u * u);
    return { x: Math.cos(th) * r, y: u, z: Math.sin(th) * r };
  };
  // Golden-ratio ordering, so any prefix of the list is evenly spread
  // through the brain (the phone build just uses fewer).
  const seeds: { d: Vec3; soma: Vec3 }[] = [];
  for (let i = 0; i < count; i++) {
    const t = (i * 0.6180339887 + 0.05) % 1;
    const y = 0.88 - t * 1.5;
    const rad = Math.sqrt(1 - y * y);
    const th = i * 2.39996323 + rand() * 0.4;
    const d = { x: Math.cos(th) * rad, y, z: Math.sin(th) * rad };
    const s = cortexPoint(d);
    const k = 0.6 + rand() * 0.18;
    seeds.push({ d, soma: { x: s.x * k, y: s.y * k, z: s.z * k } });
  }

  const neurons: Neuron[] = seeds.map((seed, i) => {
    const { soma } = seed;
    // Aim the axon at one of the nearer neighbours (not the nearest, so the
    // connections are long enough to read as wiring).
    const others = seeds.map((o, j) => ({ j, dist: vdist(o.soma, soma) })).filter((o) => o.j !== i).sort((a, b) => a.dist - b.dist);
    const target = others[Math.min(others.length - 1, 1 + Math.floor(rand() * 4))]?.j ?? (i + 1) % count;
    const to = seeds[target]!.soma;

    const dendrites: Vec3[][] = [];
    const primaries = 5 + Math.floor(rand() * 3);
    for (let p = 0; p < primaries; p++) {
      let dir = randDir();
      let pt = soma;
      const path: Vec3[] = [pt];
      const dirs: Vec3[] = [];
      for (let s = 0; s < 3; s++) {
        dir = vunit(vadd(dir, randDir(), 0.5));
        pt = vadd(pt, dir, 0.04 + rand() * 0.02);
        path.push(pt);
        dirs.push(dir);
      }
      dendrites.push(path);
      for (const b of [1, 2]) {
        let bd = vunit(vadd(dirs[b]!, randDir(), 0.9));
        let bp = path[b + 1]!;
        const branch: Vec3[] = [bp];
        for (let s = 0; s < 2; s++) {
          bd = vunit(vadd(bd, randDir(), 0.4));
          bp = vadd(bp, bd, 0.03 + rand() * 0.014);
          branch.push(bp);
        }
        dendrites.push(branch);
      }
    }

    // The axon: a quadratic arc pulled toward the middle of the brain.
    const mid = vadd({ x: (soma.x + to.x) / 2, y: (soma.y + to.y) / 2, z: (soma.z + to.z) / 2 }, { x: 0, y: 0, z: 0 });
    const ctrl = vadd({ x: mid.x * 0.55, y: mid.y * 0.55, z: mid.z * 0.55 }, randDir(), 0.1);
    const axon: Vec3[] = [];
    const steps = 18;
    for (let s = 0; s <= steps; s++) {
      const t = (s / steps) * 0.94;
      const u = 1 - t;
      axon.push({
        x: u * u * soma.x + 2 * u * t * ctrl.x + t * t * to.x,
        y: u * u * soma.y + 2 * u * t * ctrl.y + t * t * to.y,
        z: u * u * soma.z + 2 * u * t * ctrl.z + t * t * to.z,
      });
    }
    const end = axon[axon.length - 1]!;
    const tangent = vunit({ x: end.x - axon[axon.length - 2]!.x, y: end.y - axon[axon.length - 2]!.y, z: end.z - axon[axon.length - 2]!.z });
    const boutons: Vec3[][] = [0, 1, 2].map(() => {
      const bd = vunit(vadd(tangent, randDir(), 0.8));
      return [end, vadd(end, bd, 0.03 + rand() * 0.02)];
    });
    return { soma, dendrites, axon, boutons, target };
  });

  // Electrodes: thin shanks that go in from outside the cortex and end on a
  // neuron, each with a contact pad and a trailing wire.
  const electrodes: Electrode[] = [];
  seeds.forEach((seed, i) => {
    if (i % 5 !== 0 || seed.d.y < -0.2) return;
    const surface = cortexPoint(seed.d);
    const pad = vadd(surface, seed.d, 0.34);
    const far = vadd(vadd(pad, seed.d, 0.3), randDir(), 0.16);
    const wire: Vec3[] = [];
    for (let s = 0; s <= 6; s++) {
      const t = s / 6;
      const u = 1 - t;
      const c = vadd(pad, seed.d, 0.34);
      wire.push({
        x: u * u * pad.x + 2 * u * t * c.x + t * t * far.x,
        y: u * u * pad.y + 2 * u * t * c.y + t * t * far.y,
        z: u * u * pad.z + 2 * u * t * c.z + t * t * far.z,
      });
    }
    electrodes.push({ neuron: i, path: [seed.soma, surface, pad], pad, wire });
  });
  return { neurons, electrodes };
}

function glowSprite(rgb: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, `rgba(${rgb}, 1)`);
  grad.addColorStop(0.22, `rgba(${rgb}, 0.45)`);
  grad.addColorStop(1, `rgba(${rgb}, 0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return c;
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * The memory graph as an object you can pick up: a brain built from a
 * couple of thousand points (real hemispheres, fissure, folds, cerebellum
 * and stem), with every saved person held around it on a thread to the
 * patch of cortex that "remembers" them.
 *
 * Drag to turn it, use the controls to zoom or pull the people further
 * out, click anyone (or pick them from the list underneath) to bring them
 * to the front and read what GIVIT knows. Left alone it turns slowly.
 *
 * Canvas 2D with a hand-rolled perspective projection: no 3D library.
 */
export type GraphJourney = {
  /** 0..1 scroll progress through the section the graph is pinned in. */
  progress: React.MutableRefObject<number>;
};

// In the scroll-zoom section the camera is driven by scroll instead of the
// +/- buttons: whole brain, then into it, then onto one person.
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => x * x * (3 - 2 * x);
function journeyZoom(p: number) {
  return 0.95 + 0.55 * smooth(clamp01(p / 0.3)) + 1.1 * smooth(clamp01((p - 0.3) / 0.25)) + 1.3 * smooth(clamp01((p - 0.55) / 0.25));
}

export function RelationshipGraph({ journey }: { journey?: GraphJourney } = {}) {
  const { user } = useAuth();
  const journeyPicked = useRef(false);
  const [people, setPeople] = useState<GraphPerson[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [spinning, setSpinning] = useState(true);
  const [spread, setSpread] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [photoVersion, setPhotoVersion] = useState(0);

  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Everything the render loop reads lives in refs, so changing a control
  // never tears the loop down and restarts it.
  const view = useRef({ yaw: 1.15, pitch: 0.16, vyaw: 0, vpitch: 0, targetYaw: null as number | null, targetPitch: null as number | null });
  const live = useRef({ spinning: true, spread: 1, zoom: 1, selectedId: null as string | null, hoverId: null as string | null });
  const hits = useRef<{ id: string; x: number; y: number; r: number }[]>([]);
  const images = useRef(new Map<string, HTMLImageElement>());

  live.current.spinning = spinning;
  live.current.spread = spread;
  live.current.zoom = zoom;
  live.current.selectedId = selectedId;

  const brain = useMemo(buildBrain, []);

  useEffect(() => {
    if (!user) { setPeople(EXAMPLE_PEOPLE); return; }
    let mounted = true;
    getGiftRecipients(user.id).then((rows: any[]) => {
      if (!mounted) return;
      setPeople(rows.slice(0, MAX_PEOPLE).map((r) => ({
        id: r.id,
        name: r.name,
        relationship: r.relationship || "",
        interests: r.interests ?? [],
        photoUrl: r.photo_url ?? null,
      })));
    }).catch(() => { if (mounted) setPeople([]); });
    return () => { mounted = false; };
  }, [user]);

  useEffect(() => {
    const onChange = () => setPhotoVersion((v) => v + 1);
    window.addEventListener(RECIPIENT_PHOTOS_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(RECIPIENT_PHOTOS_CHANGED_EVENT, onChange);
  }, []);

  // Photos are drawn into the canvas, so each needs a loaded <img>.
  useEffect(() => {
    if (!people) return;
    for (const person of people) {
      const url = recipientPhotoUrl(user?.id, { id: person.id }) ?? person.photoUrl;
      const existing = images.current.get(person.id);
      if (!url) { images.current.delete(person.id); continue; }
      if (existing?.src === url) continue;
      const img = new Image();
      img.decoding = "async";
      img.src = url;
      images.current.set(person.id, img);
    }
  }, [people, user, photoVersion]);

  const nodes = useMemo(
    () => (people ?? []).map((person, i, all) => {
      const dir = fibonacciDirection(i, all.length);
      return { person, dir, anchor: cortexPoint(dir) };
    }),
    [people],
  );

  function focusPerson(id: string | null) {
    setSelectedId(id);
    const node = nodes.find((n) => n.person.id === id);
    if (!node) { view.current.targetYaw = null; view.current.targetPitch = null; return; }
    // Turn the model so this person faces the viewer.
    const horizontal = Math.hypot(node.dir.x, node.dir.z);
    view.current.targetYaw = Math.atan2(-node.dir.x, node.dir.z);
    view.current.targetPitch = Math.atan2(node.dir.y, horizontal) * 0.7;
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !wrap || !ctx || nodes.length === 0) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = 0;
    let height = 0;
    function resize() {
      width = wrap!.clientWidth;
      height = journey ? Math.max(300, wrap!.clientHeight) : Math.round(Math.min(620, Math.max(380, width * 0.6)));
      canvas!.style.height = journey ? "100%" : `${height}px`;
      canvas!.width = Math.round(width * dpr);
      canvas!.height = Math.round(height * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    // --- neurons, electrodes and the signals between them -------------
    // At most MAX_PULSES signals are alive at once. A signal leaves a
    // neuron, runs down its axon, lights the neuron it reaches, and may
    // carry on from there. Nothing moves with reduced motion.
    const neural = buildNeurons(width < 640 ? 18 : 34);
    const neurons = neural.neurons;
    const act = new Float32Array(neurons.length);
    const alphaOf = new Float32Array(neurons.length);
    const axonXY = neurons.map((n) => new Float32Array(n.axon.length * 2));
    type Pulse = { n: number; t: number; speed: number; gen: number };
    const pulses: Pulse[] = [];
    const MAX_PULSES = 12;
    const TAU = Math.PI * 2;
    const iceGlow = glowSprite("150, 220, 255");
    let nextIdle = 600;
    let lastT = 0;
    let lastSelected: string | null = null;

    function fire(i: number, gen = 0) {
      act[i] = 1;
      if (pulses.length < MAX_PULSES) pulses.push({ n: i, t: 0, speed: 0.5 + Math.random() * 0.35, gen });
    }
    // Saving or changing a person sets the whole network off.
    function onRecipients() {
      if (reduceMotion) return;
      for (let k = 0; k < 7; k++) fire(Math.floor(Math.random() * neurons.length));
    }
    window.addEventListener(RECIPIENTS_CHANGED_EVENT, onRecipients);

    function drawNeural(time: number, cosY: number, sinY: number, cosP: number, sinP: number, cx: number, cy: number, R: number, zoom: number, selected: string | null) {
      const c = ctx!;
      const dt = Math.min(64, Math.max(0, time - lastT));
      lastT = time;

      if (reduceMotion) {
        act.fill(0.16);
      } else {
        const decay = Math.exp(-dt / 380);
        for (let i = 0; i < act.length; i++) act[i] = act[i]! * decay;
        for (let k = pulses.length - 1; k >= 0; k--) {
          const p = pulses[k]!;
          p.t += (dt / 1000) * p.speed;
          if (p.t >= 1) {
            const tgt = neurons[p.n]!.target;
            pulses.splice(k, 1);
            act[tgt] = 1;
            if (p.gen < 4 && Math.random() < 0.7) fire(tgt, p.gen + 1);
          }
        }
        if (time > nextIdle && pulses.length < 5) {
          fire(Math.floor(Math.random() * neurons.length));
          nextIdle = time + 450 + Math.random() * 700;
        }
        // Picking someone sets off the neurons nearest the patch of cortex that remembers them.
        if (selected && selected !== lastSelected) {
          const node = nodes.find((n) => n.person.id === selected);
          if (node) {
            neurons
              .map((n, i) => ({ i, d: vdist(n.soma, node.anchor) }))
              .sort((a, b) => a.d - b.d)
              .slice(0, 3)
              .forEach((o) => fire(o.i));
          }
        }
      }
      lastSelected = selected;

      const zs = 0.7 + Math.sqrt(zoom) * 0.5;
      const dim = selected ? 0.55 : 1;
      const proj = (p: Vec3) => project(p, cosY, sinY, cosP, sinP, cx, cy, R);

      // A faint cool light from the upper left, against the ember cortex.
      const rim = c.createRadialGradient(cx - R * 0.3, cy - R * 0.35, 0, cx - R * 0.3, cy - R * 0.35, R * 1.4);
      rim.addColorStop(0, "rgba(110, 190, 255, 0.07)");
      rim.addColorStop(1, "rgba(110, 190, 255, 0)");
      c.fillStyle = rim;
      c.fillRect(0, 0, width, height);
      c.lineCap = "round";
      c.lineJoin = "round";

      for (let i = 0; i < neurons.length; i++) {
        const n = neurons[i]!;
        const s = proj(n.soma);
        const a = (0.1 + 0.9 * Math.pow((s.z + 1.1) / 2.2, 2)) * dim;
        const f = act[i]!;
        alphaOf[i] = a;

        c.beginPath();
        for (const path of n.dendrites) {
          const q0 = proj(path[0]!);
          c.moveTo(q0.sx, q0.sy);
          for (let j = 1; j < path.length; j++) { const q = proj(path[j]!); c.lineTo(q.sx, q.sy); }
        }
        c.strokeStyle = `rgba(255, 170, 140, ${(0.32 + 0.45 * f) * a})`;
        c.lineWidth = 0.9 * zs;
        c.stroke();

        const xy = axonXY[i]!;
        c.beginPath();
        for (let j = 0; j < n.axon.length; j++) {
          const q = proj(n.axon[j]!);
          xy[j * 2] = q.sx; xy[j * 2 + 1] = q.sy;
          if (j === 0) c.moveTo(q.sx, q.sy); else c.lineTo(q.sx, q.sy);
        }
        c.strokeStyle = `rgba(255, 120, 150, ${(0.28 + 0.4 * f) * a})`;
        c.lineWidth = 0.75 * zs;
        c.stroke();

        c.beginPath();
        for (const b of n.boutons) {
          const q0 = proj(b[0]!); const q1 = proj(b[1]!);
          c.moveTo(q0.sx, q0.sy); c.lineTo(q1.sx, q1.sy);
        }
        c.strokeStyle = `rgba(255, 170, 140, ${(0.3 + 0.4 * f) * a})`;
        c.lineWidth = 0.7 * zs;
        c.stroke();
        c.fillStyle = `rgba(255, 205, 185, ${0.8 * a})`;
        for (const b of n.boutons) {
          const q = proj(b[1]!);
          c.beginPath(); c.arc(q.sx, q.sy, 1.1 * zs * q.k, 0, TAU); c.fill();
        }

        const r = (2.8 + 1.8 * f) * s.k * zs;
        c.beginPath();
        c.arc(s.sx, s.sy, r, 0, TAU);
        c.fillStyle = `rgba(255, 226, 206, ${(0.5 + 0.5 * f) * a})`;
        c.fill();
        if (f > 0.04) {
          const g = r * (3 + 4 * f);
          c.globalAlpha = Math.min(1, f * a * 1.2);
          c.drawImage(iceGlow, s.sx - g, s.sy - g, g * 2, g * 2);
          c.globalAlpha = 1;
        }
      }

      // Signals, drawn over the wiring: a bright head with a fading tail.
      for (const p of pulses) {
        const xy = axonXY[p.n]!;
        const last = xy.length / 2 - 1;
        const a = alphaOf[p.n]!;
        const at = (t: number): [number, number] => {
          const u = Math.max(0, Math.min(1, t)) * last;
          const i0 = Math.min(last - 1, Math.floor(u));
          const fr = u - i0;
          return [xy[i0 * 2]! + (xy[i0 * 2 + 2]! - xy[i0 * 2]!) * fr, xy[i0 * 2 + 1]! + (xy[i0 * 2 + 3]! - xy[i0 * 2 + 1]!) * fr];
        };
        for (let j = 0; j < 7; j++) {
          const t1 = p.t - j * 0.03;
          if (t1 <= 0) break;
          const [x0, y0] = at(t1 - 0.03);
          const [x1, y1] = at(t1);
          c.beginPath();
          c.moveTo(x0, y0); c.lineTo(x1, y1);
          c.strokeStyle = `rgba(170, 230, 255, ${(1 - j / 7) * 0.9 * a})`;
          c.lineWidth = (2.2 - j * 0.2) * zs;
          c.stroke();
        }
        const [hx, hy] = at(p.t);
        const g = 7 * zs;
        c.globalAlpha = Math.min(1, a * 1.3);
        c.drawImage(iceGlow, hx - g, hy - g, g * 2, g * 2);
        c.globalAlpha = 1;
        c.beginPath();
        c.arc(hx, hy, 1.4 * zs, 0, TAU);
        c.fillStyle = `rgba(235, 250, 255, ${a})`;
        c.fill();
      }

      // Electrodes: a silver shank into the neuron, a contact pad outside
      // the cortex, and a ripple on the pad whenever its neuron fires.
      for (const e of neural.electrodes) {
        const f = act[e.neuron]!;
        const a = alphaOf[e.neuron]!;
        c.beginPath();
        e.path.forEach((pt, j) => { const q = proj(pt); if (j === 0) c.moveTo(q.sx, q.sy); else c.lineTo(q.sx, q.sy); });
        c.strokeStyle = `rgba(205, 228, 248, ${(0.6 + 0.3 * f) * a})`;
        c.lineWidth = 1.1 * zs;
        c.stroke();
        c.beginPath();
        e.wire.forEach((pt, j) => { const q = proj(pt); if (j === 0) c.moveTo(q.sx, q.sy); else c.lineTo(q.sx, q.sy); });
        c.strokeStyle = `rgba(205, 228, 248, ${0.3 * a})`;
        c.lineWidth = 0.8 * zs;
        c.stroke();
        const pp = proj(e.pad);
        c.beginPath();
        c.arc(pp.sx, pp.sy, 2.4 * zs * pp.k, 0, TAU);
        c.fillStyle = `rgba(225, 240, 255, ${(0.55 + 0.4 * f) * a})`;
        c.fill();
        c.beginPath();
        c.arc(pp.sx, pp.sy, 4.6 * zs * pp.k, 0, TAU);
        c.strokeStyle = `rgba(150, 215, 255, ${0.35 * a})`;
        c.lineWidth = 0.7 * zs;
        c.stroke();
        if (f > 0.1) {
          c.beginPath();
          c.arc(pp.sx, pp.sy, (4 + (1 - f) * 20 * zs) * pp.k, 0, TAU);
          c.strokeStyle = `rgba(150, 220, 255, ${f * 0.6 * a})`;
          c.stroke();
        }
      }
    }

    let visible = true;
    const io = new IntersectionObserver(([entry]) => { visible = Boolean(entry?.isIntersecting); });
    io.observe(canvas);

    // --- pointer: drag to rotate, tap to select ---------------------
    let dragging = false;
    let moved = 0;
    let lastX = 0;
    let lastY = 0;
    function localPoint(e: PointerEvent) {
      const rect = canvas!.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }
    function hitTest(x: number, y: number) {
      // Front-most first: hits are stored back to front.
      for (let i = hits.current.length - 1; i >= 0; i--) {
        const h = hits.current[i]!;
        if (Math.abs(x - h.x) <= h.r && Math.abs(y - h.y) <= h.r) return h.id;
      }
      return null;
    }
    function onDown(e: PointerEvent) {
      dragging = true; moved = 0; lastX = e.clientX; lastY = e.clientY;
      canvas!.setPointerCapture(e.pointerId);
      view.current.targetYaw = null; view.current.targetPitch = null;
    }
    function onMove(e: PointerEvent) {
      if (dragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX; lastY = e.clientY;
        moved += Math.abs(dx) + Math.abs(dy);
        view.current.vyaw = dx * 0.006;
        view.current.vpitch = dy * 0.004;
        view.current.yaw += view.current.vyaw;
        view.current.pitch = Math.max(-0.9, Math.min(0.9, view.current.pitch + view.current.vpitch));
      } else {
        const p = localPoint(e);
        const id = hitTest(p.x, p.y);
        live.current.hoverId = id;
        canvas!.style.cursor = id ? "pointer" : "grab";
      }
    }
    function onUp(e: PointerEvent) {
      if (!dragging) return;
      dragging = false;
      if (moved < 6) {
        const p = localPoint(e);
        const id = hitTest(p.x, p.y);
        focusPersonRef.current(id);
      }
    }
    function onLeave() { live.current.hoverId = null; }
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("pointerleave", onLeave);

    function project(p: Vec3, cosY: number, sinY: number, cosP: number, sinP: number, cx: number, cy: number, R: number) {
      const x1 = p.x * cosY + p.z * sinY;
      const z1 = -p.x * sinY + p.z * cosY;
      const y2 = p.y * cosP - z1 * sinP;
      const z2 = p.y * sinP + z1 * cosP;
      const k = FOCAL / (FOCAL - z2);
      return { sx: cx + x1 * R * k, sy: cy - y2 * R * k, z: z2, k };
    }

    function draw(time: number) {
      const v = view.current;
      const state = live.current;

      if (journey) {
        const p = journey.progress.current;
        state.zoom = reduceMotion ? 1.6 : journeyZoom(p);
        state.spread = 1;
        // Stage 3 lands on one person; scrolling back out lets go of them.
        if (p >= 0.58 && !journeyPicked.current && nodes[0]) {
          journeyPicked.current = true;
          focusPersonRef.current(nodes[0].person.id);
        } else if (p < 0.5 && journeyPicked.current) {
          journeyPicked.current = false;
          focusPersonRef.current(null);
        }
      }

      // Ease toward a focused person, otherwise coast and (optionally) idle-spin.
      if (v.targetYaw != null && v.targetPitch != null) {
        let diff = (v.targetYaw - v.yaw) % (Math.PI * 2);
        if (diff > Math.PI) diff -= Math.PI * 2;
        if (diff < -Math.PI) diff += Math.PI * 2;
        v.yaw += diff * 0.07;
        v.pitch += (v.targetPitch - v.pitch) * 0.07;
      } else if (!dragging) {
        v.yaw += v.vyaw;
        v.pitch = Math.max(-0.9, Math.min(0.9, v.pitch + v.vpitch));
        v.vyaw *= 0.94; v.vpitch *= 0.9;
        if (state.spinning && !reduceMotion && !state.selectedId) v.yaw += 0.0022;
      }

      const cosY = Math.cos(v.yaw), sinY = Math.sin(v.yaw);
      const cosP = Math.cos(v.pitch), sinP = Math.sin(v.pitch);
      const cx = width / 2;
      const cy = height / 2 + 6;
      const R = Math.min(width * 0.3, height * 0.4) * state.zoom;

      ctx!.clearRect(0, 0, width, height);

      // Soft light behind the model.
      const glow = ctx!.createRadialGradient(cx, cy, 0, cx, cy, R * 2.2);
      glow.addColorStop(0, "rgba(229, 89, 63, 0.13)");
      glow.addColorStop(0.5, "rgba(255, 47, 135, 0.05)");
      glow.addColorStop(1, "rgba(255, 47, 135, 0)");
      ctx!.fillStyle = glow;
      ctx!.fillRect(0, 0, width, height);

      // --- the brain ------------------------------------------------
      ctx!.globalCompositeOperation = "lighter";
      const pulse = reduceMotion ? 0 : time * 0.0006;
      for (const p of brain) {
        const q = project(p, cosY, sinY, cosP, sinP, cx, cy, R);
        const depth = (q.z + 1.1) / 2.2; // 0 back .. 1 front
        // A slow wave of activity crossing the cortex front to back.
        const wave = 0.85 + 0.15 * Math.sin(p.z * 5 - pulse * 3 + p.x * 2);
        const alpha = p.bright * (0.1 + 0.9 * depth * depth) * wave * 1.05;
        const r = EMBER[0] + (CORAL[0] - EMBER[0]) * (1 - p.tone);
        const g = EMBER[1] + (CORAL[1] - EMBER[1]) * (1 - p.tone) + 60 * p.bright * depth;
        const b = EMBER[2] + (CORAL[2] - EMBER[2]) * (1 - p.tone);
        const size = p.size * q.k * (0.7 + state.zoom * 0.5) * 0.78;
        ctx!.fillStyle = `rgba(${r | 0}, ${Math.min(255, g) | 0}, ${b | 0}, ${Math.min(1, alpha)})`;
        ctx!.fillRect(q.sx - size / 2, q.sy - size / 2, size, size);
      }
      drawNeural(time, cosY, sinY, cosP, sinP, cx, cy, R, state.zoom, state.selectedId);
      ctx!.globalCompositeOperation = "source-over";

      // --- people ---------------------------------------------------
      const shell = 1.42 * state.spread;
      const drawn = nodes.map((node) => {
        const bob = reduceMotion ? 0 : Math.sin(time * 0.0009 + node.dir.x * 5) * 0.025;
        const pos = { x: node.dir.x * shell, y: node.dir.y * shell * 0.82 + bob, z: node.dir.z * shell };
        return {
          node,
          at: project(pos, cosY, sinY, cosP, sinP, cx, cy, R),
          anchor: project(node.anchor, cosY, sinY, cosP, sinP, cx, cy, R),
          pos,
        };
      }).sort((a, b) => a.at.z - b.at.z);

      hits.current = [];
      for (const d of drawn) {
        const { person } = d.node;
        const isSelected = person.id === state.selectedId;
        const isHover = person.id === state.hoverId;
        const front = (d.at.z + shell) / (shell * 2); // 0 back .. 1 front
        const dim = state.selectedId && !isSelected ? 0.45 : 1;
        const alpha = (0.35 + 0.65 * front) * dim;

        // Thread from the cortex out to the person.
        const mx = (d.at.sx + d.anchor.sx) / 2 + (d.at.sy - d.anchor.sy) * 0.12;
        const my = (d.at.sy + d.anchor.sy) / 2 - (d.at.sx - d.anchor.sx) * 0.12;
        ctx!.beginPath();
        ctx!.moveTo(d.anchor.sx, d.anchor.sy);
        ctx!.quadraticCurveTo(mx, my, d.at.sx, d.at.sy);
        ctx!.strokeStyle = `rgba(255, 140, 110, ${(isSelected ? 0.9 : 0.28) * alpha})`;
        ctx!.lineWidth = isSelected ? 1.4 : 0.8;
        ctx!.stroke();

        // A signal travelling along the thread of whoever is in focus.
        if ((isSelected || isHover) && !reduceMotion) {
          const t = (time * 0.0007) % 1;
          const px = (1 - t) * (1 - t) * d.anchor.sx + 2 * (1 - t) * t * mx + t * t * d.at.sx;
          const py = (1 - t) * (1 - t) * d.anchor.sy + 2 * (1 - t) * t * my + t * t * d.at.sy;
          ctx!.beginPath();
          ctx!.arc(px, py, 2.4, 0, Math.PI * 2);
          ctx!.fillStyle = "rgba(255, 220, 200, 0.95)";
          ctx!.fill();
        }

        // Interests: tiny marks around the person, with labels only for
        // whoever is in focus so the model stays readable.
        const half = (isSelected ? 30 : isHover ? 26 : 21) * d.at.k * (0.75 + state.zoom * 0.25);
        const shown = person.interests.slice(0, 6);
        shown.forEach((interest, i) => {
          const angle = (i / Math.max(1, shown.length)) * Math.PI * 2 + (reduceMotion ? 0 : time * 0.00025) + d.node.dir.x * 3;
          const orbit = half * (isSelected ? 2.6 : 1.75);
          const ix = d.at.sx + Math.cos(angle) * orbit;
          const iy = d.at.sy + Math.sin(angle) * orbit * 0.8;
          ctx!.beginPath();
          ctx!.arc(ix, iy, isSelected ? 2.6 : 1.6, 0, Math.PI * 2);
          ctx!.fillStyle = `rgba(255, 47, 135, ${0.85 * alpha})`;
          ctx!.fill();
          if (isSelected) {
            ctx!.beginPath();
            ctx!.moveTo(d.at.sx, d.at.sy);
            ctx!.lineTo(ix, iy);
            ctx!.strokeStyle = "rgba(255, 47, 135, 0.25)";
            ctx!.lineWidth = 0.7;
            ctx!.stroke();
            ctx!.font = "500 11px Inter, ui-sans-serif, system-ui, sans-serif";
            ctx!.textAlign = Math.cos(angle) >= 0 ? "left" : "right";
            ctx!.textBaseline = "middle";
            ctx!.fillStyle = "rgba(255, 255, 255, 0.82)";
            const label = interest.length > 18 ? `${interest.slice(0, 17)}…` : interest;
            ctx!.fillText(label, ix + (Math.cos(angle) >= 0 ? 7 : -7), iy);
          }
        });

        // The portrait itself: photo if there is one, monogram if not.
        const x = d.at.sx - half;
        const y = d.at.sy - half;
        const corner = half * 0.42;
        ctx!.save();
        ctx!.globalAlpha = alpha;
        if (isSelected || isHover) {
          ctx!.shadowColor = "rgba(229, 89, 63, 0.8)";
          ctx!.shadowBlur = 22;
        }
        roundedRect(ctx!, x, y, half * 2, half * 2, corner);
        ctx!.fillStyle = "#17161b";
        ctx!.fill();
        ctx!.shadowBlur = 0;
        ctx!.clip();
        const img = images.current.get(person.id);
        if (img && img.complete && img.naturalWidth > 0) {
          const scale = Math.max((half * 2) / img.naturalWidth, (half * 2) / img.naturalHeight);
          const w = img.naturalWidth * scale;
          const h = img.naturalHeight * scale;
          ctx!.drawImage(img, d.at.sx - w / 2, d.at.sy - h / 2, w, h);
        } else {
          ctx!.fillStyle = "rgba(255, 255, 255, 0.88)";
          ctx!.font = `300 ${Math.round(half * 0.85)}px Inter, ui-sans-serif, system-ui, sans-serif`;
          ctx!.textAlign = "center";
          ctx!.textBaseline = "middle";
          ctx!.fillText(initials(person.name), d.at.sx, d.at.sy + 1);
          // Same corner ribbon as the monogram portraits elsewhere.
          ctx!.translate(x + half * 1.62, y + half * 0.38);
          ctx!.rotate(Math.PI / 4);
          const band = ctx!.createLinearGradient(-half, 0, half, 0);
          band.addColorStop(0, "rgb(229, 89, 63)");
          band.addColorStop(1, "rgb(255, 47, 135)");
          ctx!.fillStyle = band;
          ctx!.fillRect(-half, -half * 0.09, half * 2, half * 0.18);
        }
        ctx!.restore();

        ctx!.save();
        ctx!.globalAlpha = alpha;
        roundedRect(ctx!, x, y, half * 2, half * 2, corner);
        ctx!.strokeStyle = isSelected ? "rgba(229, 89, 63, 1)" : "rgba(255, 255, 255, 0.22)";
        ctx!.lineWidth = isSelected ? 1.8 : 1;
        ctx!.stroke();
        ctx!.font = `${isSelected ? 600 : 500} ${isSelected ? 13 : 11.5}px Inter, ui-sans-serif, system-ui, sans-serif`;
        ctx!.textAlign = "center";
        ctx!.textBaseline = "top";
        ctx!.fillStyle = "rgba(255, 255, 255, 0.9)";
        const shortName = person.name.length > 16 ? `${person.name.slice(0, 15)}…` : person.name;
        ctx!.fillText(shortName, d.at.sx, d.at.sy + half + 7);
        ctx!.restore();

        hits.current.push({ id: person.id, x: d.at.sx, y: d.at.sy, r: Math.max(half, 18) });
      }
    }

    let raf = 0;
    function loop(time: number) {
      if (visible && !document.hidden) draw(time);
      raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener(RECIPIENTS_CHANGED_EVENT, onRecipients);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
    };
  }, [brain, nodes]);

  // The render loop is set up once per data change; it reaches the
  // current focusPerson through this ref.
  const focusPersonRef = useRef(focusPerson);
  focusPersonRef.current = focusPerson;

  if (!people) return null;
  const isExample = !user;

  if (journey && people.length > 0) {
    const sel = people.find((p) => p.id === selectedId) ?? null;
    return (
      <div ref={wrapRef} className="relative h-full w-full" style={{ background: BG }}>
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={`A 3D brain with ${people.length} ${isExample ? "example " : "saved "}${people.length === 1 ? "person" : "people"} connected to it. Scroll to move closer.`}
          className="block h-full w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
        />
        <ul className="sr-only">{people.map((p) => <li key={p.id}>{p.name}{p.relationship ? `, ${p.relationship}` : ""}</li>)}</ul>
        {sel && (
          <div className="slide-up absolute inset-x-3 bottom-4 flex items-center gap-4 rounded-2xl bg-black/70 p-3 backdrop-blur-md sm:inset-x-auto sm:bottom-8 sm:left-8 sm:w-80 sm:p-4">
            <PersonPortrait recipientId={sel.id} name={sel.name} photoUrl={sel.photoUrl} size="md" editable={false} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-light tracking-tight text-white">{sel.name}</p>
              <p className="truncate text-xs text-white/55">
                {[sel.relationship, sel.interests.length ? sel.interests.slice(0, 3).join(", ") : "nothing known yet"].filter(Boolean).join(" · ")}
              </p>
              {!isExample && (
                <Link
                  href={`/gift?q=${encodeURIComponent(`Gift for ${sel.name}${sel.interests.length ? `, loves ${sel.interests.slice(0, 4).join(", ")}` : ""}`)}`}
                  className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-givit-ember hover:underline"
                >
                  <RibbonBow className="h-3.5 w-3.5" /> Find a gift
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }
  if (journey) return null;

  const heading = (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-widest text-givit-ember">
          <span className="tech-dot" /> Memory
        </p>
        <h2 className="mt-1 text-3xl font-light tracking-tight text-foreground md:text-4xl">
          Everyone, in <span className="font-semibold">one mind</span>
        </h2>
      </div>
      {isExample ? (
        <p className="max-w-xs text-right text-xs text-muted-foreground">
          An example with made-up people. <Link href="/signup?next=/home" className="givit-link font-semibold">Create an account</Link> to build your own.
        </p>
      ) : (
        <Link href="/people" className="givit-link shrink-0 text-sm font-medium">Manage people →</Link>
      )}
    </div>
  );

  if (people.length === 0) {
    return (
      <section className="container py-10 md:py-14">
        {heading}
        <Link
          href="/people"
          className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border py-14 text-center transition hover:border-givit-ember/50"
        >
          <UserRound className="h-7 w-7 text-givit-ember" />
          <p className="font-semibold text-givit-ink">Nothing to remember yet</p>
          <p className="max-w-sm text-sm text-muted-foreground">Add a person and they appear here, connected to what GIVIT learns about them over time.</p>
        </Link>
      </section>
    );
  }

  const selected = people.find((p) => p.id === selectedId) ?? null;
  const interestTotal = people.reduce((sum, p) => sum + p.interests.length, 0);
  const controlClass = "flex h-8 w-8 items-center justify-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-givit-ember";

  return (
    <section className="container py-10 md:py-14">
      {heading}

      <div ref={wrapRef} className="relative overflow-hidden rounded-3xl" style={{ background: BG }}>
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={`A rotating 3D brain with ${people.length} saved ${people.length === 1 ? "person" : "people"} connected to it. Use the list below to select someone.`}
          className="block w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
        />

        {/* Readout, top left: plain numbers, no chrome. */}
        <div className="pointer-events-none absolute left-4 top-4 font-mono text-[10px] uppercase leading-relaxed tracking-widest text-white/45 sm:left-6 sm:top-5">
          <p><span className="text-white/85">{String(people.length).padStart(2, "0")}</span> people</p>
          <p><span className="text-white/85">{String(interestTotal).padStart(2, "0")}</span> things known</p>
          <p className="mt-1 hidden text-white/30 sm:block">Drag to turn</p>
        </div>

        {/* Controls, top right. */}
        <div className="absolute right-3 top-3 flex items-center gap-0.5 rounded-full bg-white/[0.06] p-1 backdrop-blur-sm sm:right-5 sm:top-4">
          <button type="button" className={controlClass} onClick={() => setSpinning((s) => !s)} aria-label={spinning ? "Pause rotation" : "Resume rotation"} title={spinning ? "Pause rotation" : "Resume rotation"}>
            {spinning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>
          <button type="button" className={controlClass} onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.15).toFixed(2)))} aria-label="Zoom out" title="Zoom out">
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button type="button" className={controlClass} onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.15).toFixed(2)))} aria-label="Zoom in" title="Zoom in">
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            className={controlClass}
            onClick={() => { setZoom(1); setSpread(1); focusPerson(null); view.current.pitch = 0.18; view.current.vyaw = 0; view.current.vpitch = 0; }}
            aria-label="Reset view"
            title="Reset view"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Spread: how far the people sit from the brain. */}
        <label className="absolute bottom-4 right-4 hidden items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-white/45 sm:flex sm:right-6">
          Spread
          <input
            type="range"
            min={0.8}
            max={1.5}
            step={0.01}
            value={spread}
            onChange={(e) => setSpread(Number(e.target.value))}
            className="h-1 w-28 cursor-pointer accent-[#e5593f]"
          />
        </label>

        {/* Whoever is in focus. */}
        {selected && (
          <div className="slide-up absolute inset-x-3 bottom-3 flex items-center gap-4 rounded-2xl bg-black/70 p-3 backdrop-blur-md sm:inset-x-auto sm:bottom-5 sm:left-5 sm:w-80 sm:p-4">
            <PersonPortrait recipientId={selected.id} name={selected.name} photoUrl={selected.photoUrl} size="md" editable={!isExample} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-light tracking-tight text-white">{selected.name}</p>
              <p className="truncate text-xs text-white/55">
                {[selected.relationship, selected.interests.length ? `${selected.interests.length} thing${selected.interests.length === 1 ? "" : "s"} known` : "nothing known yet"].filter(Boolean).join(" · ")}
              </p>
              <Link
                href={`/gift?q=${encodeURIComponent(`Gift for ${selected.name}${selected.interests.length ? `, loves ${selected.interests.slice(0, 4).join(", ")}` : ""}`)}`}
                className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-givit-ember hover:underline"
              >
                <RibbonBow className="h-3.5 w-3.5" /> Find a gift
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* The same people as real buttons: the keyboard and screen-reader
          route into the model, and a quick index for everyone else. */}
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
        {people.map((person) => (
          <button
            key={person.id}
            type="button"
            onClick={() => focusPerson(person.id === selectedId ? null : person.id)}
            aria-pressed={person.id === selectedId}
            className={`border-b pb-0.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-givit-ember ${
              person.id === selectedId ? "border-givit-ember font-semibold text-givit-ember" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {person.name}
          </button>
        ))}
      </div>
    </section>
  );
}
