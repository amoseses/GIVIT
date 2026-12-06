import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { Check, Crown } from "lucide-react";

import { GiftBox3D } from "@/components/ui/gift-box-3d";
import { useAuth } from "@/lib/auth/use-auth";
import { MEMBERSHIP_PERKS, MEMBERSHIP_PRICE_LABEL, MEMBERSHIP_TIERS, isActiveMember, startMembershipCheckout } from "@/lib/credits/credits";
import { trackUserEvent } from "@/lib/monitoring";

// Free and Gold as two gift boxes. Each box sits on top of a frosted-glass
// card; scrolling them into view opens the boxes (a hop and a burst of
// sparkles) and the glass unfolds beneath. With reduced motion, everything
// is simply shown open. Prices and perks come from credits.ts, the same
// numbers Stripe charges.

const FREE_PERKS = [
  "Gift AI, free, as much as you like",
  "Save the people you shop for and their dates",
  "The whole Marketplace, with lowest-price sorting",
  "Wishlists you can share",
] as const;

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

function Sparkles({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <i
          key={i}
          className="gold-spark"
          style={{ ["--a" as string]: `${i * 60 + 15}deg`, animationDelay: `${i * 40}ms` }}
        />
      ))}
    </span>
  );
}

function TierCard({
  tone,
  title,
  price,
  blurb,
  perks,
  delayMs,
  action,
  reduced,
}: {
  tone: "free" | "gold";
  title: string;
  price: string;
  blurb: string;
  perks: readonly string[];
  delayMs: number;
  action: React.ReactNode;
  reduced: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(reduced);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (reduced) { setOpen(true); return; }
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setOpen(true); return; }
    let timer = 0;
    const io = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) { timer = window.setTimeout(() => setOpen(true), delayMs); io.disconnect(); }
    }, { threshold: 0.35 });
    io.observe(el);
    return () => { io.disconnect(); window.clearTimeout(timer); };
  }, [reduced, delayMs]);

  const gold = tone === "gold";
  // Tilt stays under 6 degrees: enough to feel like glass, never enough to read as a gimmick.
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduced || e.pointerType === "touch") return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    setTilt({ x: -py * 8, y: px * 8 });
  };

  return (
    <div ref={ref} className="relative pt-12">
      <div
        className={`pointer-events-none absolute left-1/2 top-0 z-10 -translate-x-1/2 transition-transform duration-500 ease-out ${open ? "-translate-y-1" : "translate-y-3"}`}
        style={open && !reduced ? { animation: "gold-hop 700ms ease-out 1" } : undefined}
      >
        <GiftBox3D size={gold ? 76 : 64} glow={gold ? 0.7 : 0.25} rotation={reduced ? { x: -18, y: 35 } : undefined} />
        <Sparkles show={open && !reduced && gold} />
      </div>
      <div
        onPointerMove={onMove}
        onPointerLeave={() => setTilt({ x: 0, y: 0 })}
        style={{
          transform: `perspective(900px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
          transition: "transform 220ms ease-out, opacity 600ms ease, filter 600ms ease",
          opacity: open ? 1 : 0.35,
          filter: open ? "none" : "blur(6px)",
        }}
        className={`relative overflow-hidden rounded-3xl border p-7 pt-14 backdrop-blur-xl md:p-8 md:pt-16 ${
          gold
            ? "border-amber-300/40 bg-gradient-to-br from-white/25 via-white/10 to-amber-200/10 shadow-2xl shadow-givit-ember/20 dark:from-white/12 dark:via-white/[0.05] dark:to-amber-300/10"
            : "border-border/60 bg-gradient-to-br from-white/20 via-white/5 to-transparent shadow-xl shadow-black/10 dark:from-white/[0.07] dark:via-white/[0.03]"
        }`}
      >
        {gold && <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-52 w-52 rounded-full bg-amber-300/25 blur-3xl" />}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/15 to-transparent" />
        <div className="relative">
          <p className={`flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest ${gold ? "text-amber-500 dark:text-amber-300" : "text-muted-foreground"}`}>
            {gold && <Crown className="h-3.5 w-3.5" />} {title}
          </p>
          <p className="mt-3 flex items-baseline gap-1.5">
            <span className="text-4xl font-semibold tracking-tight text-foreground">{price}</span>
            {gold && <span className="text-sm text-muted-foreground">/ month</span>}
          </p>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{blurb}</p>
          <ul className="mt-5 space-y-2.5">
            {perks.map((perk, i) => (
              <li
                key={perk}
                className="flex items-start gap-2.5 text-sm text-foreground"
                style={{ opacity: open ? 1 : 0, transform: open ? "none" : "translateY(8px)", transition: `opacity 500ms ease ${i * 90 + 150}ms, transform 500ms ease ${i * 90 + 150}ms` }}
              >
                <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${gold ? "bg-amber-400/25 text-amber-600 dark:text-amber-300" : "bg-givit-ember/15 text-givit-ember"}`}>
                  <Check className="h-3 w-3" />
                </span>
                {perk}
              </li>
            ))}
          </ul>
          <div className="mt-7">{action}</div>
        </div>
      </div>
    </div>
  );
}

export function GiftBoxTiers() {
  const { user, profile } = useAuth();
  const [, navigate] = useLocation();
  const reduced = usePrefersReducedMotion();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const member = isActiveMember(profile?.membership_status);
  const tier = MEMBERSHIP_TIERS[0];

  async function join() {
    setError("");
    trackUserEvent("membership_cta_click", { source: "membership_page", signedIn: Boolean(user) });
    if (!user) { navigate("/signup?next=/membership"); return; }
    setBusy(true);
    const err = await startMembershipCheckout(tier.id);
    if (err) { setError(err); setBusy(false); }
  }

  const goldCta = member ? (
    <Link href="/account#membership" className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-br from-amber-300 to-amber-500 px-6 text-sm font-bold text-black shadow-lg shadow-amber-500/30 transition hover:brightness-105 active:scale-[0.98]">
      <Crown className="h-4 w-4" /> You're Gold. Manage
    </Link>
  ) : (
    <>
      <button
        type="button"
        onClick={() => void join()}
        disabled={busy}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full givit-gradient px-6 text-sm font-bold text-white givit-glow transition hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.98] disabled:opacity-60"
      >
        <Crown className="h-4 w-4" /> {busy ? "Opening checkout..." : user ? "Get Gold" : "Create account to get Gold"}
      </button>
      {error ? <p role="alert" className="mt-2 text-xs text-destructive">{error}</p> : null}
      <p className="mt-2 text-center text-[11px] text-muted-foreground">Cancel any time. Checkout is handled by Stripe.</p>
    </>
  );

  const freeCta = (
    <Link href={user ? "/gift" : "/signup"} className="inline-flex h-11 w-full items-center justify-center rounded-full border border-border bg-background/60 px-6 text-sm font-semibold text-foreground transition hover:bg-muted active:scale-[0.98]">
      {user ? "Open Gift AI" : "Create a free account"}
    </Link>
  );

  return (
    <div className="mx-auto grid max-w-4xl gap-8 md:grid-cols-2 md:gap-6">
      <TierCard tone="free" title="Free" price="$0" blurb="Everything you need to find the right gift." perks={FREE_PERKS} delayMs={0} action={freeCta} reduced={reduced} />
      <TierCard tone="gold" title="GIVIT Gold" price={MEMBERSHIP_PRICE_LABEL} blurb="The same gifts, for less. Gold shows you the cheaper pick behind every savings tag." perks={MEMBERSHIP_PERKS} delayMs={450} action={goldCta} reduced={reduced} />
    </div>
  );
}
