// Runs after `vite build`. The site is a client-rendered SPA, so crawlers get
// help from static files written into dist/:
//   - sitemap-index.xml + sitemap-N.xml (at most 50,000 URLs each)
//   - real HTML (title, description, canonical, Product JSON-LD) for the best
//     catalog items and for the gift-guide pages
// Only items with a real price and a decent gift_score are listed; the rest of
// the catalog stays searchable on the site but is not offered to search engines.
//
// This never fails the build: with no Supabase credentials it still writes the
// sitemap for the curated catalog, categories and guides.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const dist = path.join(root, "dist");
const ORIGIN = "https://www.givit.site";
const MAX_PRODUCT_PAGES = 5000; // prerendered with full HTML
const MAX_SITEMAP_PRODUCTS = 20000; // listed in the sitemap
const MIN_INDEX_SCORE = 0.6; // keep in step with the noindex rule in pages/product-detail.tsx
const SITEMAP_CHUNK = 50000;

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const jsonLd = (obj) => JSON.stringify(obj).replace(/</g, "\\u003c");

function read(p) { return fs.readFileSync(p, "utf8"); }

const guides = JSON.parse(read(path.join(root, "src/lib/gift-guides.json")));
const marketplaceSource = read(path.join(root, "src/lib/data/marketplace.ts"));
let seedSlugs = [...marketplaceSource.matchAll(/^\s*\{ slug: "([a-z0-9-]+)",.*affiliateUrl:/gm)].map((m) => m[1]);

// The curated catalog is assembled in code, so the reliable way to list every
// slug is to bundle that module with Vite and ask it. Falls back to the
// partial list above if that cannot run.
async function curatedSlugs() {
  try {
    const { build } = await import("vite");
    const out = path.join(root, "node_modules/.cache/seo-seed");
    await build({
      configFile: false,
      logLevel: "silent",
      root,
      resolve: { alias: { "@": path.join(root, "src") } },
      ssr: { noExternal: true },
      build: { ssr: path.join(root, "src/lib/data/marketplace.ts"), outDir: out, emptyOutDir: true, rollupOptions: { output: { format: "esm", entryFileNames: "seed.mjs" } } },
    });
    const mod = await import(pathToFileURL(path.join(out, "seed.mjs")).href);
    const slugs = mod.getAllMarketplaceProducts().map((p) => p.slug);
    if (slugs.length > seedSlugs.length) seedSlugs = slugs;
  } catch (e) {
    console.log(`[seo] could not bundle the curated catalog (${String(e.message).slice(0, 80)}); using a partial list`);
  }
}
const categorySlugs = [...new Set([...marketplaceSource.matchAll(/^\s*\{ id: "cat-[^"]*", slug: "([a-z0-9-]+)"/gm)].map((m) => m[1]))];

async function rest(pathAndQuery, init = {}) {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("no Supabase credentials in the build environment");
  const res = await fetch(`${url.replace(/\/$/, "")}/rest/v1/${pathAndQuery}`, {
    ...init,
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`${pathAndQuery.split("?")[0]} -> ${res.status}`);
  return res.json();
}

async function topCatalogItems() {
  const out = [];
  let after = null;
  while (out.length < MAX_SITEMAP_PRODUCTS) {
    const filter = `gift_score=gte.${MIN_INDEX_SCORE}&last_seen_at=gt.${new Date(Date.now() - 30 * 864e5).toISOString()}`;
    const cursor = after ? `&or=(gift_score.lt.${after.score},and(gift_score.eq.${after.score},id.lt.${after.id}))` : "";
    const rows = await rest(`catalog_items?select=id,slug,title,description,price_cents,image_url,retailer,rating,review_count,gift_score&${filter}${cursor}&order=gift_score.desc,id.desc&limit=1000`);
    out.push(...rows);
    if (rows.length < 1000) break;
    const last = rows[rows.length - 1];
    after = { score: last.gift_score, id: last.id };
  }
  return out.slice(0, MAX_SITEMAP_PRODUCTS);
}

async function guideItems(query) {
  const rows = await rest("rpc/catalog_search", {
    method: "POST",
    body: JSON.stringify({ p_q: query.q ?? null, p_cat: query.cat ?? null, p_min: null, p_max: query.max ? Number(query.max) : null, p_sort: query.sort ?? "best", p_limit: 24 }),
  });
  return rows.map((r) => r.item);
}

function page(template, { title, description, path: urlPath, body = "", extraHead = "" }) {
  const url = `${ORIGIN}${urlPath}`;
  let html = template
    .replace(/<title>.*?<\/title>/s, `<title>${esc(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(description)}" />`)
    .replace(/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${esc(title)}" />`)
    .replace(/<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${esc(description)}" />`)
    .replace(/<meta name="twitter:title" content="[^"]*" \/>/, `<meta name="twitter:title" content="${esc(title)}" />`)
    .replace(/<meta name="twitter:description" content="[^"]*" \/>/, `<meta name="twitter:description" content="${esc(description)}" />`)
    .replace("</head>", `    <link rel="canonical" href="${esc(url)}" />\n${extraHead}  </head>`);
  if (body) html = html.replace('<div id="root"></div>', `<div id="root">${body}</div>`);
  return html;
}

function write(rel, content) {
  const file = path.join(dist, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

const money = (cents) => (cents / 100).toFixed(2);

async function main() {
  if (!fs.existsSync(path.join(dist, "index.html"))) { console.log("[seo] no dist/index.html, skipping"); return; }
  const template = read(path.join(dist, "index.html"));
  await curatedSlugs();

  let items = [];
  try { items = await topCatalogItems(); } catch (e) { console.log(`[seo] catalog not read (${e.message}); sitemap covers curated pages only`); }

  // Admin-managed and Etsy-synced products (the `products` table) are curated too.
  let adminSlugs = [];
  try { adminSlugs = (await rest("products?select=slug&is_published=eq.true&is_approved=eq.true&limit=2000")).map((r) => r.slug); } catch { /* not readable in this build */ }

  const urls = [
    "/", "/products", "/gift", "/membership", "/gifts", "/about",
    ...categorySlugs.map((c) => `/products?category=${c}`),
    ...guides.map((g) => `/gifts/${g.slug}`),
    ...seedSlugs.map((s) => `/products/${s}`),
    ...adminSlugs.map((s) => `/products/${s}`),
    ...items.map((i) => `/products/${i.slug}`),
  ];

  // Product pages with real HTML, for the best items.
  for (const item of items.slice(0, MAX_PRODUCT_PAGES)) {
    const ld = {
      "@context": "https://schema.org",
      "@type": "Product",
      name: item.title,
      image: item.image_url,
      description: item.description || item.title,
      sku: item.slug,
      offers: { "@type": "Offer", price: money(item.price_cents), priceCurrency: "USD", url: `${ORIGIN}/products/${item.slug}` },
    };
    if (item.retailer) ld.brand = { "@type": "Brand", name: item.retailer };
    if (item.rating && item.review_count > 0) ld.aggregateRating = { "@type": "AggregateRating", ratingValue: Number(item.rating), reviewCount: item.review_count };
    write(`products/${item.slug}/index.html`, page(template, {
      title: `${item.title} | GIVIT`,
      description: `${item.title}${item.retailer ? ` from ${item.retailer}` : ""} for $${money(item.price_cents)}. See how it compares and find the best price on GIVIT.`,
      path: `/products/${item.slug}`,
      extraHead: `    <script type="application/ld+json">${jsonLd(ld)}</script>\n`,
      body: `<main><h1>${esc(item.title)}</h1><p>$${money(item.price_cents)}${item.retailer ? ` at ${esc(item.retailer)}` : ""}</p></main>`,
    }));
  }

  // Gift guides: h1, intro, and the current top picks as plain links.
  for (const g of guides) {
    let picks = [];
    try { picks = await guideItems(g.query); } catch { /* the guide still gets its heading and intro */ }
    const list = picks.length ? `<ul>${picks.map((p) => `<li><a href="/products/${esc(p.slug)}">${esc(p.title)}</a> $${money(p.price_cents)}</li>`).join("")}</ul>` : "";
    write(`gifts/${g.slug}/index.html`, page(template, {
      title: `${g.title} | GIVIT`,
      description: g.description,
      path: `/gifts/${g.slug}`,
      body: `<main><h1>${esc(g.title)}</h1><p>${esc(g.description)}</p>${list}</main>`,
    }));
  }

  // Sitemaps.
  const unique = [...new Set(urls)];
  const chunks = [];
  for (let i = 0; i < unique.length; i += SITEMAP_CHUNK) chunks.push(unique.slice(i, i + SITEMAP_CHUNK));
  const today = new Date().toISOString().slice(0, 10);
  chunks.forEach((chunk, i) => {
    write(`sitemap-${i + 1}.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${chunk.map((u) => `  <url><loc>${esc(ORIGIN + u)}</loc><lastmod>${today}</lastmod></url>`).join("\n")}\n</urlset>\n`);
  });
  write("sitemap-index.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${chunks.map((_, i) => `  <sitemap><loc>${ORIGIN}/sitemap-${i + 1}.xml</loc><lastmod>${today}</lastmod></sitemap>`).join("\n")}\n</sitemapindex>\n`);
  console.log(`[seo] ${unique.length} URLs in ${chunks.length} sitemap file(s); ${Math.min(items.length, MAX_PRODUCT_PAGES)} product pages and ${guides.length} guides prerendered`);
}

main().catch((e) => console.log(`[seo] skipped: ${e.message}`));
