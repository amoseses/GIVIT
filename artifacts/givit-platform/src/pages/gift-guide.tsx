import { useEffect, useMemo } from "react";
import { Link, useParams } from "wouter";

import { PageShell } from "@/components/layout/page-shell";
import { CatalogMore } from "@/components/product/catalog-more";
import { ProductGrid } from "@/components/product/product-grid";
import { getAllMarketplaceProducts } from "@/lib/data/data-layer";
import guides from "@/lib/gift-guides.json";
import NotFound from "@/pages/not-found";

type Guide = (typeof guides)[number];

// Plain-word match against what the curated catalog knows about each item.
function curatedFor(guide: Guide) {
  const { q, max } = guide.query as { q?: string; max?: string };
  const needle = q?.toLowerCase();
  const cap = max ? Number(max) * 100 : null;
  return getAllMarketplaceProducts()
    .filter((p) => (cap == null || p.price_cents <= cap))
    .filter((p) => {
      if (!needle) return true;
      const hay = [p.name, ...(p.interests ?? []), ...(p.occasions ?? []), ...(p.recipients ?? [])].join(" ").toLowerCase();
      return hay.includes(needle);
    })
    .sort((a, b) => b.gift_match_score - a.gift_match_score)
    .slice(0, 24);
}

function useHead(title: string, description: string) {
  useEffect(() => {
    const prevTitle = document.title;
    const meta = document.querySelector('meta[name="description"]');
    const prevDesc = meta?.getAttribute("content") ?? "";
    document.title = `${title} | GIVIT`;
    meta?.setAttribute("content", description);
    return () => { document.title = prevTitle; meta?.setAttribute("content", prevDesc); };
  }, [title, description]);
}

export function GiftGuideIndexPage() {
  useHead("Gift guides", "Gift guides ranked for quality and price: by person, by occasion and by budget.");
  return (
    <PageShell>
      <h1 className="text-4xl font-light tracking-tight md:text-5xl">Gift <span className="givit-gradient-text font-semibold">guides</span></h1>
      <p className="mt-3 max-w-xl text-sm text-muted-foreground">Ranked for quality first, with the best pick at your price ahead of the cheapest one.</p>
      <ul className="mt-8 grid gap-3 sm:grid-cols-2">
        {guides.map((g) => (
          <li key={g.slug}>
            <Link href={`/gifts/${g.slug}`} className="block rounded-2xl border border-border/60 bg-card p-5 transition hover:-translate-y-0.5 hover:border-givit-ember/50 hover:shadow-lg">
              <p className="font-semibold text-foreground">{g.title}</p>
              <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{g.description}</p>
            </Link>
          </li>
        ))}
      </ul>
    </PageShell>
  );
}

export default function GiftGuidePage() {
  const { slug } = useParams<{ slug: string }>();
  const guide = guides.find((g) => g.slug === slug);
  useHead(guide?.title ?? "Gift guide", guide?.description ?? "");
  const curated = useMemo(() => (guide ? curatedFor(guide) : []), [guide]);
  if (!guide) return <NotFound />;
  const query = guide.query as { q?: string; max?: string; sort?: string };
  return (
    <PageShell>
      <p className="text-xs font-bold uppercase tracking-widest text-givit-ember"><Link href="/gifts" className="hover:underline">Gift guides</Link></p>
      <h1 className="mt-2 text-4xl font-light leading-tight tracking-tight md:text-5xl">{guide.title}</h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">{guide.description}</p>
      {curated.length > 0 && (
        <div className="mt-8">
          <ProductGrid products={curated} ratings={{}} compact />
        </div>
      )}
      <CatalogMore query={{ q: query.q, max: query.max, sort: query.sort ?? "best" }} />
      <p className="mt-10 text-sm text-muted-foreground">
        Want it for someone in particular? <Link href={`/gift?q=${encodeURIComponent(guide.title)}`} className="givit-link font-semibold">Ask Gift AI</Link>.
      </p>
    </PageShell>
  );
}
