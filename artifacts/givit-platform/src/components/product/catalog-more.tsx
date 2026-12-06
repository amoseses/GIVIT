import { useCallback, useEffect, useRef, useState } from "react";

import { ProductCard } from "@/components/product/product-card";
import { catalogRowToMarketplaceProduct } from "@/lib/data/data-layer";
import { fetchCatalogPage, type CatalogQuery, type CatalogRow } from "@/lib/data/catalog-search";

// "More from the full catalog": the Marketplace's curated picks come first,
// then this keeps loading real, priced items from the server as you scroll,
// 24 at a time. Hidden entirely when the catalog is unavailable or has
// nothing for this search, so the page never shows an empty promise.
export function CatalogMore({ query }: { query: CatalogQuery }) {
  const [rows, setRows] = useState<CatalogRow[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [available, setAvailable] = useState(true);
  const [loading, setLoading] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const generation = useRef(0);
  const key = JSON.stringify([query.q, query.cat, query.min, query.max, query.sort]);

  // A new search or filter starts the list over.
  useEffect(() => {
    generation.current += 1;
    setRows([]); setCursor(null); setDone(false); setAvailable(true); setLoading(false);
  }, [key]);

  const loadMore = useCallback(async () => {
    if (loading || done || !available) return;
    const mine = generation.current;
    setLoading(true);
    const page = await fetchCatalogPage({ ...query, cursor });
    if (mine !== generation.current) return;
    setLoading(false);
    if (!page) { setAvailable(false); return; }
    setRows((prev) => {
      const seen = new Set(prev.map((r) => r.id));
      return [...prev, ...page.items.filter((r) => !seen.has(r.id))];
    });
    setCursor(page.nextCursor);
    if (!page.nextCursor) setDone(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, done, available, cursor, key]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !available || done || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => { if (entry?.isIntersecting) void loadMore(); }, { rootMargin: "800px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [loadMore, available, done]);

  if (!available || (done && rows.length === 0)) return null;

  return (
    <section aria-label="More from the full catalog" className="mt-10">
      {rows.length > 0 && (
        <div className="mb-4">
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-givit-ember">The full catalog</p>
          <h2 className="mt-1 text-2xl font-light tracking-tight text-foreground">More to <span className="font-semibold">explore</span></h2>
        </div>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
        {rows.map((r) => {
          const p = catalogRowToMarketplaceProduct(r);
          return (
            <ProductCard
              key={r.id}
              product={p}
              images={p.images}
              avgRating={r.rating ?? undefined}
              reviewCount={r.review_count}
              compact
            />
          );
        })}
      </div>
      {!done && <div ref={sentinel} aria-hidden="true" className="h-10" />}
      {loading && <p className="py-4 text-center text-xs text-muted-foreground">Loading more...</p>}
    </section>
  );
}
