import { PageShell } from "@/components/layout/page-shell";
import { GiftBoxTiers } from "@/components/membership/gift-box-tiers";
import { Reveal } from "@/components/ui/reveal";

export default function MembershipPage() {
  return (
    <PageShell wide>
      <section className="mx-auto max-w-3xl pb-6 pt-4 text-center md:pb-10">
        <Reveal variant="blur">
          <p className="text-xs font-bold uppercase tracking-widest text-givit-ember">Membership</p>
          <h1 className="mt-3 text-4xl font-light leading-[1.05] tracking-tight md:text-6xl">
            Gift AI is free. <span className="givit-gradient-text font-semibold">Gold</span> saves you money.
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground md:text-base">
            GIVIT makes money one way: members. No ads, no brand deals in rankings, no markups on the gifts we find.
          </p>
        </Reveal>
      </section>
      <GiftBoxTiers />
      <section className="mx-auto mt-14 grid max-w-4xl gap-6 text-sm text-muted-foreground md:grid-cols-3">
        <div>
          <h2 className="font-semibold text-foreground">What is a "cheaper pick"?</h2>
          <p className="mt-1.5 leading-relaxed">When GIVIT finds the same or a closely matching gift for less than the list price, it tags it "Found 20% lower". Gold shows you which one it is and where to buy it.</p>
        </div>
        <div>
          <h2 className="font-semibold text-foreground">Can I cancel?</h2>
          <p className="mt-1.5 leading-relaxed">Any time, from your account. You keep Gold until the end of the period you paid for.</p>
        </div>
        <div>
          <h2 className="font-semibold text-foreground">Will Gift AI stay free?</h2>
          <p className="mt-1.5 leading-relaxed">Yes. Talking to Gift AI, saving people and browsing the Marketplace never need a membership.</p>
        </div>
      </section>
    </PageShell>
  );
}
