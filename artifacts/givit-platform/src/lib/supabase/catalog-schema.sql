-- GIVIT catalog: the server-side cache of every priced item we have seen.
-- Run this once in the Supabase SQL editor (Dashboard > SQL > New query).
-- Safe to re-run.
--
-- Why: the Marketplace used to load a ~590-item seed catalog plus at most 500
-- admin products into the browser. That cannot reach hundreds of thousands of
-- items. Everything beyond the curated set now lives here and is searched on
-- the server (api/metadata.ts ?action=catalog_search), 24 items per page.

create extension if not exists pg_trgm;

-- array_to_string is only STABLE, and a generated column needs IMMUTABLE.
-- For text[] it is safe to declare it so.
create or replace function public.catalog_tags_text(t text[]) returns text
  language sql immutable parallel safe as $$ select array_to_string(t, ' ') $$;

create table if not exists public.catalog_items (
  id            bigint generated always as identity primary key,
  source        text not null,                 -- 'etsy' | 'feed:<name>' | 'ebay' | ...
  source_id     text not null,                 -- the id inside that source
  slug          text not null unique,          -- URL slug used by /products/<slug>
  title         text not null,
  description   text,
  price_cents   integer not null check (price_cents > 0),
  currency      text not null default 'USD',
  image_url     text,
  retailer      text,
  retailer_url  text,                          -- outbound / affiliate link
  rating        numeric(3,2),                  -- 0..5, null when unknown
  review_count  integer not null default 0,
  category      text,                          -- one of the marketplace category slugs
  tags          text[] not null default '{}',
  gift_score    real not null default 0,       -- 0..1, set at upsert time (see server/api-lib/catalog.mjs)
  last_seen_at  timestamptz not null default now(),
  created_at    timestamptz not null default now(),
  search        tsvector generated always as (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(retailer, '') || ' ' || coalesce(category, '') || ' ' || coalesce(public.catalog_tags_text(tags), '')), 'B')
  ) stored,
  unique (source, source_id)
);

create index if not exists catalog_items_search_idx   on public.catalog_items using gin (search);
create index if not exists catalog_items_title_trgm   on public.catalog_items using gin (title gin_trgm_ops);
create index if not exists catalog_items_browse_idx   on public.catalog_items (category, gift_score desc, id desc);
create index if not exists catalog_items_score_idx    on public.catalog_items (gift_score desc, id desc);
create index if not exists catalog_items_price_idx    on public.catalog_items (price_cents, id);
create index if not exists catalog_items_seen_idx     on public.catalog_items (last_seen_at);

-- Reads are public (product pages read one row by slug); every write goes
-- through the server with the service-role key, which bypasses RLS.
alter table public.catalog_items enable row level security;
drop policy if exists "catalog_items_public_read" on public.catalog_items;
create policy "catalog_items_public_read" on public.catalog_items
  for select using (last_seen_at > now() - interval '45 days');

-- One page of search results. Keyset pagination: pass the last row's
-- sv and id back as p_after_sv / p_after_id to get the next page.
--
-- Sorts:
--   relevance  text match (or gift_score when there is no query)
--   best       gift_score, boosted for items just under p_max
--              ("the best gift at your price", not just the cheapest)
--   price_asc / price_desc / rating
-- Items not seen for 30 days are treated as gone.
create or replace function public.catalog_search(
  p_q text default null,
  p_cat text default null,
  p_min integer default null,       -- dollars
  p_max integer default null,       -- dollars
  p_sort text default 'relevance',
  p_after_sv double precision default null,
  p_after_id bigint default null,
  p_limit integer default 24
)
returns table (sv double precision, item jsonb)
language plpgsql
stable
as $$
declare
  q text := nullif(btrim(coalesce(p_q, '')), '');
  tsq tsquery := case when nullif(btrim(coalesce(p_q, '')), '') is null then null else websearch_to_tsquery('english', btrim(p_q)) end;
begin
  return query
  select b.sv, to_jsonb(b.c) - 'search'
  from (
    select c,
      (case p_sort
        when 'price_asc'  then -c.price_cents::double precision
        when 'price_desc' then  c.price_cents::double precision
        when 'rating'     then (coalesce(c.rating, 0) * 1000 + least(c.review_count, 999))::double precision
        when 'best'       then c.gift_score::double precision * (
                                case when p_max is null or p_max <= 0 then 1.0
                                     else 0.6 + 0.4 * (c.price_cents::double precision / (p_max * 100.0)) end)
        else case when tsq is null then c.gift_score::double precision
                  else (ts_rank_cd(c.search, tsq, 32) * 2 + c.gift_score)::double precision end
      end) as sv,
      c.id as cid
    from public.catalog_items c
    where c.last_seen_at > now() - interval '30 days'
      and (tsq is null or c.search @@ tsq or c.title % q)
      and (nullif(p_cat, '') is null or c.category = p_cat)
      and (p_min is null or c.price_cents >= p_min * 100)
      and (p_max is null or p_max <= 0 or c.price_cents <= p_max * 100)
  ) b
  where p_after_sv is null or (b.sv, b.cid) < (p_after_sv, p_after_id)
  order by b.sv desc, b.cid desc
  limit least(greatest(p_limit, 1), 48);
end;
$$;

grant execute on function public.catalog_search(text, text, integer, integer, text, double precision, bigint, integer) to service_role;
