// Bulk-load a retailer product feed (CSV or JSON Lines) into the catalog.
// This is how the catalog reaches hundreds of thousands of items: affiliate
// networks (Awin, CJ, Rakuten, Impact, ShareASale) hand out feeds of whole
// stores, and every row here keeps its real price, picture and outbound link.
//
//   node server/catalog-import.mjs --file feed.csv --source feed:awin-acme \
//     --map '{"source_id":"aw_product_id","title":"product_name","price":"search_price","image_url":"merchant_image_url","retailer_url":"aw_deep_link","retailer":"merchant_name","category":"merchant_category","description":"description"}'
//
// --map says which of the file's columns holds each field (column name, or a
// dotted path for JSON Lines). `price` is in dollars; use price_cents instead
// if the feed is already in cents. Rows without a title, price, https picture
// and link are skipped. Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in
// the environment (they are read, never printed). Run catalog-schema.sql first.
import fs from "node:fs";
import readline from "node:readline";
import { upsertCatalogItems } from "./api-lib/catalog.mjs";

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : fallback;
}

const file = arg("file");
const source = arg("source");
const map = JSON.parse(arg("map", "{}"));
const batchSize = Math.min(1000, Number(arg("batch", "500")));
if (!file || !source || !map.title || !(map.price || map.price_cents)) {
  console.error("Usage: node server/catalog-import.mjs --file <csv|jsonl> --source feed:<name> --map '<json>'  (map needs at least title and price)");
  process.exit(1);
}

// One CSV line, with "quoted, fields" and "" escapes. Feeds with line breaks
// inside quoted fields should be converted to JSON Lines first.
function parseCsvLine(line, delimiter) {
  const out = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

const pick = (row, key) => (key ? String(key).split(".").reduce((o, k) => (o == null ? o : o[k]), row) : undefined);

function toItem(row) {
  const price = map.price_cents ? Number(pick(row, map.price_cents)) : Math.round(Number(String(pick(row, map.price)).replace(/[^0-9.]/g, "")) * 100);
  return {
    source,
    source_id: pick(row, map.source_id) ?? pick(row, map.retailer_url),
    title: pick(row, map.title),
    description: pick(row, map.description),
    price_cents: price,
    image_url: pick(row, map.image_url),
    retailer: pick(row, map.retailer) ?? map.retailer_name,
    retailer_url: pick(row, map.retailer_url),
    rating: pick(row, map.rating),
    review_count: pick(row, map.review_count),
    category: pick(row, map.category),
  };
}

const isJson = /\.jsonl?$|\.ndjson$/i.test(file);
const rl = readline.createInterface({ input: fs.createReadStream(file, "utf8"), crlfDelay: Infinity });
let header = null;
let delimiter = ",";
let batch = [];
let read = 0;
let stored = 0;

async function flush() {
  if (batch.length === 0) return;
  const res = await upsertCatalogItems(batch);
  stored += res.stored;
  batch = [];
  process.stdout.write(`\r${read} rows read, ${stored} stored`);
}

for await (const line of rl) {
  if (!line.trim()) continue;
  let row;
  if (isJson) {
    try { row = JSON.parse(line); } catch { continue; }
  } else if (!header) {
    delimiter = line.includes("\t") && !line.includes(",") ? "\t" : line.split("|").length > line.split(",").length ? "|" : ",";
    header = parseCsvLine(line, delimiter).map((h) => h.trim());
    continue;
  } else {
    const cells = parseCsvLine(line, delimiter);
    row = Object.fromEntries(header.map((h, i) => [h, cells[i]]));
  }
  read += 1;
  batch.push(toItem(row));
  if (batch.length >= batchSize) await flush();
}
await flush();
console.log(`\nDone: ${read} rows read, ${stored} stored, ${read - stored} skipped (missing title, price, https picture or link).`);
