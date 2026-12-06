import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { Bell, Brain, Heart, UserRound } from "lucide-react";

import { RelationshipGraph } from "@/components/personalization/relationship-graph";
import { computeInsights, type Insight } from "@/components/personalization/relationship-insights";
import { CountUp } from "@/components/ui/count-up";
import { useIsMobile } from "@/hooks/use-mobile";
import { useAuth } from "@/lib/auth/use-auth";
import { RECIPIENTS_CHANGED_EVENT, getGiftRecipients } from "@/lib/supabase/db";

// The dashboard's memory section. One tall, pinned scene: as you scroll, the
// camera keeps moving in. The whole brain, then into it, then onto a single
// person, then what GIVIT has worked out about everyone. Scrolling is plain
// native scrolling; the page never hijacks it. With reduced motion, or on a
// phone, the same content is a calm static block instead.

const SECTION_VH = 280;
const STAGES = ["brain", "inside", "person", "insight"] as const;

// Signed-out visitors see a labelled example, with dates relative to today.
function exampleRows() {
  const day = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  return [
    { name: "Maya", interests: ["ceramics", "trail running", "oat lattes"], notes: "Liked: Pour-over set", gift_occasions: [{ occasion: "Birthday", occasion_date: day(12) }] },
    { name: "Dad", interests: ["fly fishing", "jazz records"], notes: "", gift_occasions: [{ occasion: "Father's Day", occasion_date: day(30) }] },
    { name: "Priya", interests: ["film cameras", "houseplants", "ramen", "poetry"], notes: "Liked: Mini film camera\nLiked: Herb kit", gift_occasions: [] },
    { name: "Jordan", interests: ["cycling", "espresso", "sci-fi"], notes: "", gift_occasions: [{ occasion: "Anniversary", occasion_date: day(38) }] },
    { name: "Nana", interests: ["gardening", "crosswords"], notes: "", gift_occasions: [] },
    { name: "Sam", interests: [], notes: "", gift_occasions: [] },
  ];
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(mql.matches);
    mql.addEventListener("change", on);
    return () => mql.removeEventListener("change", on);
  }, []);
  return reduced;
}

function InsightPanel({ insight, sample }: { insight: Insight; sample: boolean }) {
  return (
    <div className="space-y-5 text-white">
      <div className="flex flex-wrap items-stretch divide-x divide-white/15">
        <p className="flex items-center gap-2 py-1 pr-5"><UserRound className="h-4 w-4 text-givit-coral" /><span><CountUp value={insight.peopleCount} className="font-mono text-2xl font-bold" /> <span className="text-xs text-white/60">{insight.peopleCount === 1 ? "person" : "people"}</span></span></p>
        <p className="flex items-center gap-2 px-5 py-1"><Brain className="h-4 w-4 text-givit-coral" /><span><CountUp value={insight.interestCount} className="font-mono text-2xl font-bold" /> <span className="text-xs text-white/60">interests</span></span></p>
        <p className="flex items-center gap-2 py-1 pl-5"><Heart className="h-4 w-4 text-givit-coral" /><span><CountUp value={insight.lovedCount} className="font-mono text-2xl font-bold" /> <span className="text-xs text-white/60">loved gifts</span></span></p>
      </div>
      {insight.upcoming.length > 0 && (
        <div>
          <p className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-givit-coral"><Bell className="h-3 w-3" /> Coming up</p>
          <div className="divide-y divide-white/10">
            {insight.upcoming.map((occ, i) => (
              <Link
                key={i}
                href={`/gift?q=${encodeURIComponent(`Gift for ${occ.name}, ${occ.label.toLowerCase()}`)}`}
                className="flex items-center justify-between gap-2 py-2 text-sm transition hover:text-givit-coral"
              >
                <span><span className="font-semibold">{occ.name}</span>'s {occ.label.toLowerCase()}</span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${occ.daysUntil <= 14 ? "bg-red-500/20 text-red-300" : "bg-amber-400/15 text-amber-200"}`}>{occ.daysUntil === 0 ? "today" : `${occ.daysUntil}d`}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
      {insight.needsDetail.length > 0 && (
        <p className="text-sm text-white/75">
          GIVIT doesn't know much about {insight.needsDetail.join(" or ")} yet.{" "}
          {sample ? null : <Link href="/people" className="font-semibold text-givit-coral hover:underline">Add an interest</Link>}
        </p>
      )}
    </div>
  );
}

function Copy({ eyebrow, title, body, show, align = "left" }: { eyebrow: string; title: React.ReactNode; body: string; show: boolean; align?: "left" | "right" }) {
  return (
    <div
      aria-hidden={!show}
      className={`absolute top-[16%] max-w-sm text-white transition-all duration-700 ease-out sm:top-[22%] ${align === "left" ? "left-6 sm:left-12" : "right-6 sm:right-12"} ${show ? "translate-y-0 opacity-100 blur-0" : "pointer-events-none translate-y-4 opacity-0 blur-sm"}`}
    >
      <p className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-widest text-givit-coral"><span className="tech-dot" /> {eyebrow}</p>
      <h2 className="mt-2 text-3xl font-light leading-tight tracking-tight sm:text-5xl">{title}</h2>
      <p className="mt-3 text-sm leading-relaxed text-white/60">{body}</p>
    </div>
  );
}

export function BrainJourney() {
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const reduced = usePrefersReducedMotion();
  const sectionRef = useRef<HTMLElement>(null);
  const progress = useRef(0);
  const [stage, setStage] = useState(0);
  const [rows, setRows] = useState<any[] | null>(null);

  useEffect(() => {
    if (!user) { setRows(null); return; }
    let mounted = true;
    const load = () => getGiftRecipients(user.id).then((r: any[]) => { if (mounted) setRows(r); }).catch(() => { if (mounted) setRows([]); });
    void load();
    window.addEventListener(RECIPIENTS_CHANGED_EVENT, load);
    return () => { mounted = false; window.removeEventListener(RECIPIENTS_CHANGED_EVENT, load); };
  }, [user]);

  const sample = !user;
  const insight = useMemo(() => computeInsights(sample ? exampleRows() : rows ?? []), [sample, rows]);
  const journeyOn = !reduced && !isMobile;

  // Scroll progress through the pinned scene, written to a ref (no re-render
  // per frame); React only hears about a change of stage.
  useEffect(() => {
    if (!journeyOn) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const el = sectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const span = Math.max(1, rect.height - window.innerHeight);
      const p = Math.max(0, Math.min(1, -rect.top / span));
      progress.current = p;
      const next = p < 0.28 ? 0 : p < 0.55 ? 1 : p < 0.8 ? 2 : 3;
      setStage((s) => (s === next ? s : next));
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => { window.removeEventListener("scroll", schedule); window.removeEventListener("resize", schedule); if (frame) cancelAnimationFrame(frame); };
  }, [journeyOn]);

  // A signed-in account with nobody saved yet: an invitation, not an empty stage.
  if (user && rows && rows.length === 0) {
    return (
      <section className="container py-10 md:py-14">
        <Link href="/people" className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border py-14 text-center transition hover:border-givit-ember/50">
          <UserRound className="h-7 w-7 text-givit-ember" />
          <p className="font-semibold text-givit-ink">Nothing to remember yet</p>
          <p className="max-w-sm text-sm text-muted-foreground">Add a person and they appear here, connected to what GIVIT learns about them over time.</p>
        </Link>
      </section>
    );
  }

  if (!journeyOn) {
    return (
      <section className="container py-10 md:py-14">
        <div className="mb-6">
          <p className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-widest text-givit-ember"><span className="tech-dot" /> Memory</p>
          <h2 className="mt-1 text-3xl font-light tracking-tight text-foreground md:text-4xl">Everyone, in <span className="font-semibold">one mind</span></h2>
          {sample && <p className="mt-1 text-xs text-muted-foreground">An example with made-up people. <Link href="/signup?next=/home" className="givit-link font-semibold">Create an account</Link> to build your own.</p>}
        </div>
        <div className="h-[420px] overflow-hidden rounded-3xl"><RelationshipGraph journey={{ progress }} /></div>
        <div className="mt-4 rounded-3xl bg-[#0b0b0e] p-6"><InsightPanel insight={insight} sample={sample} /></div>
      </section>
    );
  }

  return (
    <section ref={sectionRef} aria-label="Everyone, in one mind" className="relative" style={{ height: `${SECTION_VH}vh` }}>
      <div className="sticky top-0 h-[100svh] w-full overflow-hidden bg-[#0b0b0e]">
        <RelationshipGraph journey={{ progress }} />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,#0b0b0e_100%)]" />

        <Copy show={stage === 0} eyebrow={sample ? "Memory · example" : "Memory"} title={<>Everyone, in <span className="givit-gradient-text font-semibold">one mind</span></>} body="Every person you shop for, and everything GIVIT has learned about them, in one place. Keep scrolling to go inside." />
        <Copy show={stage === 1} align="right" eyebrow="Inside" title={<>Every memory has <span className="font-semibold">a place</span></>} body="What someone loves, what to avoid, the dates that matter. Each fact is saved once, then used every time you ask for a gift." />
        <Copy show={stage === 2} align="right" eyebrow="One person" title={<>Then it is <span className="font-semibold">about them</span></>} body="Tell Gift AI something new about someone and it lands here, on their thread, ready for the next idea." />

        <div
          aria-hidden={stage !== 3}
          className={`absolute right-6 top-1/2 w-[min(26rem,44vw)] -translate-y-1/2 rounded-3xl border border-white/10 bg-black/45 p-6 backdrop-blur-xl transition-all duration-700 ease-out sm:right-12 ${stage === 3 ? "opacity-100 blur-0" : "pointer-events-none translate-x-6 opacity-0 blur-sm"}`}
        >
          <p className="mb-4 flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-widest text-givit-coral"><span className="tech-dot" /> What GIVIT knows{sample ? " · example" : ""}</p>
          <InsightPanel insight={insight} sample={sample} />
          {sample && <p className="mt-4 text-xs text-white/50">Made-up people. <Link href="/signup?next=/home" className="font-semibold text-givit-coral hover:underline">Create an account</Link> to build your own.</p>}
        </div>

        {/* Progress, and a hint while there is still scene to go. */}
        <div className="pointer-events-none absolute bottom-6 left-1/2 flex -translate-x-1/2 items-center gap-2">
          {STAGES.map((s, i) => <span key={s} className={`h-1 rounded-full transition-all duration-500 ${i === stage ? "w-8 bg-givit-coral" : "w-3 bg-white/25"}`} />)}
        </div>
      </div>
    </section>
  );
}
