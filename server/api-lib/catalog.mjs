// The server side of the catalog: write items in (from Etsy sync, retailer
// feeds, the import script) and search them out. Table and search function
// are defined in artifacts/givit-platform/src/lib/supabase/catalog-schema.sql.
import crypto from "node:crypto";
import { restFetch } from "./supabase-rest.mjs";

const UPSERT_CHUNK = 500;
const SORTS = new Set(["relevance", "best", "price_asc", "price_desc", "rating"]);

// Trust in where a listing came from, 0..1. A retailer feed is a real
// product page with real stock; a one-off marketplace listing less so.
const SOURCE_TRUST = { etsy: 0.7, ebay: 0.5 };

function slugify(text) {
  return String(text || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70);
}

// Stable and unique: the same (source, source_id) always gets the same slug,
// and the short hash keeps two items with the same title apart.
export function catalogSlug(source, sourceId, title) {
  const hash = crypto.createHash("sha1").update(`${source}:${sourceId}`).digest("hex").slice(0, 8);
  return `${slugify(title) || "item"}-${hash}`;
}

// 0..1. Rating weighted by how many people rated it (a 5.0 from 2 reviews
// should not beat a 4.7 from 2,000), plus a little for source and for having
// a picture. Search later boosts items priced just under the shopper's max,
// so this score stays about quality, not price.
export function giftScore({ rating, review_count, source, image_url }) {
  const r = Number(rating) || 0;
  const n = Math.max(0, Number(review_count) || 0);
  const trust = r > 0 ? (r / 5) * (Math.log(1 + n) / Math.log(1 + 5000)) : 0;
  const base = String(source || "").startsWith("feed:") ? 0.8 : SOURCE_TRUST[source] ?? 0.55;
  const score = 0.55 * Math.min(1, trust * 1.4) + 0.3 * base + (image_url ? 0.15 : 0);
  return Math.round(Math.min(1, Math.max(0, score)) * 1000) / 1000;
}

/** Cleans one incoming item, or returns null when it is not good enough to list. */
export function normalizeItem(raw) {
  if (!raw || typeof raw !== "object") return null;
  const source = String(raw.source || "").trim().slice(0, 40);
  const sourceId = String(raw.source_id ?? "").trim().slice(0, 120);
  const title = String(raw.title || "").replace(/\s+/g, " ").trim().slice(0, 200);
  const priceCents = Math.round(Number(raw.price_cents));
  const image = typeof raw.image_url === "string" && /^https:\/\//.test(raw.image_url) ? raw.image_url.slice(0, 600) : null;
  const url = typeof raw.retailer_url === "string" && /^https?:\/\//.test(raw.retailer_url) ? raw.retailer_url.slice(0, 1000) : null;
  // No title, price, picture or link means nothing to show or click: skip it.
  if (!source || !sourceId || !title || !Number.isFinite(priceCents) || priceCents <= 0 || priceCents > 5_000_000 || !image || !url) return null;
  const rating = Number(raw.rating);
  const reviews = Math.max(0, Math.round(Number(raw.review_count) || 0));
  const item = {
    source,
    source_id: sourceId,
    slug: catalogSlug(source, sourceId, title),
    title,
    description: raw.description ? String(raw.description).trim().slice(0, 600) : null,
    price_cents: priceCents,
    currency: "USD",
    image_url: image,
    retailer: raw.retailer ? String(raw.retailer).slice(0, 80) : null,
    retailer_url: url,
    rating: Number.isFinite(rating) && rating > 0 && rating <= 5 ? Math.round(rating * 100) / 100 : null,
    review_count: reviews,
    category: raw.category ? String(raw.category).slice(0, 60) : null,
    tags: Array.isArray(raw.tags) ? raw.tags.map((t) => String(t).toLowerCase().slice(0, 40)).slice(0, 12) : [],
    last_seen_at: new Date().toISOString(),
  };
  item.gift_score = giftScore(item);
  return item;
}

/** Inserts new items and refreshes known ones (price, picture, score, last_seen_at). */
export async function upsertCatalogItems(rawItems) {
  const seen = new Map();
  for (const raw of rawItems) {
    const item = normalizeItem(raw);
    if (item) seen.set(`${item.source}:${item.source_id}`, item);
  }
  const items = [...seen.values()];
  for (let i = 0; i < items.length; i += UPSERT_CHUNK) {
    await restFetch("catalog_items?on_conflict=source,source_id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(items.slice(i, i + UPSERT_CHUNK)),
    });
  }
  return { received: rawItems.length, stored: items.length, skipped: rawItems.length - items.length };
}

/** Etsy sync rows (shaped for the `products` table) as catalog items. */
export function catalogItemsFromEtsyRows(rows) {
  return rows.map((r) => ({
    source: "etsy",
    source_id: String(r.metadata?.etsy_listing_id ?? r.slug),
    title: r.name,
    description: String(r.description || "").split("\n\n")[0],
    price_cents: r.price_cents,
    image_url: r.images?.[0]?.storage_path,
    retailer: "Etsy",
    retailer_url: r.affiliate_url,
    category: r.metadata?.category,
    tags: r.brand ? [r.brand] : [],
  }));
}

function encodeCursor(sv, id) {
  return Buffer.from(JSON.stringify([sv, id])).toString("base64url");
}
function decodeCursor(cursor) {
  try {
    const [sv, id] = JSON.parse(Buffer.from(String(cursor), "base64url").toString("utf8"));
    return Number.isFinite(sv) && Number.isFinite(id) ? { sv, id } : null;
  } catch {
    return null;
  }
}

function intParam(v, max = 100000) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : null;
}

/** One page of results. Returns { items, nextCursor }; nextCursor is null on the last page. */
export async function searchCatalog(query) {
  const limit = Math.min(48, Math.max(1, intParam(query.limit, 48) ?? 24));
  const sort = SORTS.has(String(query.sort)) ? String(query.sort) : "relevance";
  const cursor = query.cursor ? decodeCursor(query.cursor) : null;
  const rows = await restFetch("rpc/catalog_search", {
    method: "POST",
    body: JSON.stringify({
      p_q: query.q ? String(query.q).slice(0, 100) : null,
      p_cat: query.cat ? String(query.cat).slice(0, 60) : null,
      p_min: intParam(query.min),
      p_max: intParam(query.max),
      p_sort: sort,
      p_after_sv: cursor?.sv ?? null,
      p_after_id: cursor?.id ?? null,
      p_limit: limit + 1, // one extra row says whether another page exists
    }),
  });
  const list = Array.isArray(rows) ? rows : [];
  const page = list.slice(0, limit);
  const last = page[page.length - 1];
  return {
    items: page.map((r) => r.item),
    nextCursor: list.length > limit && last ? encodeCursor(last.sv, last.item.id) : null,
  };
}
