# Catalog setup (toward 1,000,000 items)

The Marketplace shows the curated picks first, then keeps loading items from a server-side catalog as you scroll, 24 at a time. Until the steps below are done it simply shows the curated picks.

## 1. Create the table and search (once)
Open Supabase, SQL editor, paste the contents of `artifacts/givit-platform/src/lib/supabase/catalog-schema.sql`, run it. Safe to re-run.

## 2. Fill it
- **Etsy**: the existing Etsy sync (admin button, and the daily cron) now writes every listing into the catalog too. Nothing to do.
- **Retailer feeds** (the way to hundreds of thousands): download a product feed from an affiliate network (Awin, CJ, Rakuten, Impact, ShareASale), then, from the repo root with `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` set in your terminal:

```powershell
node server/catalog-import.mjs --file feed.csv --source feed:awin-acme --map '{"source_id":"aw_product_id","title":"product_name","price":"search_price","image_url":"merchant_image_url","retailer_url":"aw_deep_link","retailer":"merchant_name","category":"merchant_category"}'
```

Rows without a title, price, https picture and link are skipped. Re-running a feed refreshes prices. Items not seen for 30 days drop out of search on their own.
- **Anything else**: an admin can `POST /api/metadata?action=catalog_ingest` with `{ "items": [...] }` (up to 1000 per call).

## 3. How it ranks
`gift_score` (0 to 1) is set when an item is stored: rating weighted by review count, source trust, and having a picture. The "best" sort multiplies it by how close the price is to the shopper's max, so the best item just under the budget beats a far cheaper one.

## 4. SEO
`pnpm run build` also writes `sitemap-index.xml` plus `sitemap-N.xml` (50k URLs each, listed in `robots.txt`), real HTML with Product JSON-LD for the best ~5,000 catalog items, and the `/gifts/...` guide pages. The build needs `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (or the public anon key) to read the catalog; without them it still writes the sitemap for curated pages. Catalog items below a `gift_score` of 0.6 stay searchable on the site but are marked `noindex`.
