// Client for the server-side catalog search (api/metadata.ts ?action=catalog_search).
// The catalog can hold far more than a browser should download, so the
// Marketplace asks for one page of 24 at a time and never sees the rest.

export type CatalogQuery = {
  q?: string;
  cat?: string;
  min?: string;
  max?: string;
  sort?: string;
  cursor?: string | null;
};

export type CatalogRow = {
  id: number;
  slug: string;
  title: string;
  description: string | null;
  price_cents: number;
  image_url: string | null;
  retailer: string | null;
  retailer_url: string | null;
  rating: number | null;
  review_count: number;
  category: string | null;
  gift_score: number;
  created_at: string;
};

export type CatalogPage = { items: CatalogRow[]; nextCursor: string | null };

/** Returns null when the catalog is not available (not set up yet, or offline). */
export async function fetchCatalogPage(query: CatalogQuery, signal?: AbortSignal): Promise<CatalogPage | null> {
  const params = new URLSearchParams({ action: "catalog_search" });
  for (const [k, v] of Object.entries(query)) if (v) params.set(k, String(v));
  try {
    const res = await fetch(`/api/metadata?${params.toString()}`, { signal });
    if (!res.ok) return null;
    const body = (await res.json()) as Partial<CatalogPage>;
    return { items: Array.isArray(body.items) ? body.items : [], nextCursor: body.nextCursor ?? null };
  } catch {
    return null;
  }
}
