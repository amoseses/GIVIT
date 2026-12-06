import { useEffect, useRef, useState } from "react";

import { ProductCard } from "@/components/product/product-card";
import type { Product, ProductImage } from "@/types/database";

type Item = Product & { images: ProductImage[] };

type RatingStat = { avg_rating: number | string | null; review_count: number | null };

type Props = {
  products: Item[];
  ratings: Record<string, RatingStat | undefined>;
  compact?: boolean;
  rankContext?: { query?: string; categoryName?: string };
  shoppingFor?: { name: string; interests: string[] };
  // Overrides the query/category rankLabel below for a sort that isn't
  // "position in this search" -- namely Trending, which needs real click
  // data (not just array index) to decide which cards actually earn the
  // badge. Returning undefined for a given product falls through to the
  // normal rankContext logic.
  labelFor?: (product: Item, index: number) => string | undefined;
};

// Rendering several hundred cards at once made the page tens of thousands of
// pixels tall and slow to scroll. Show a window and grow it as the end comes
// into view; the order and the data are unchanged.
const PAGE = 48;

export function ProductGrid({ products, ratings, compact = false, rankContext, shoppingFor, labelFor }: Props) {
  const [shown, setShown] = useState(PAGE);
  const sentinel = useRef<HTMLDivElement>(null);
  const first = products[0]?.id;
  useEffect(() => { setShown(PAGE); }, [first, products.length]);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || shown >= products.length || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => { if (entry?.isIntersecting) setShown((n) => n + PAGE); }, { rootMargin: "900px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [shown, products.length]);
  return (
    <>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
      {products.slice(0, shown).map((p, index) => {
        const s = ratings[p.id];
        const avg = s?.avg_rating != null ? Number.parseFloat(String(s.avg_rating)) : null;
        const count = s?.review_count ?? 0;
        const contextLabel = rankContext?.query || rankContext?.categoryName;
        // Only badge the true top 10 of whatever list is being browsed — a
        // "#47 in Tech" label out of 700 products isn't a credible ranking
        // signal, it just reads as filler. Beyond that, leave rankLabel
        // unset so ProductCard falls back to its own top-10 category check.
        const rankLabel = labelFor?.(p, index) ?? (contextLabel && index < 10 ? `#${index + 1} in ${contextLabel}` : undefined);
        return (
          <ProductCard
            key={p.id}
            product={p}
            images={p.images}
            avgRating={avg ?? undefined}
            reviewCount={count}
            compact={compact}
            rankLabel={rankLabel}
            shoppingFor={shoppingFor}
          />
        );
      })}
    </div>
    {shown < products.length && <div ref={sentinel} aria-hidden="true" className="h-10" />}
    </>
  );
}
