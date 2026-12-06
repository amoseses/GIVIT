import type { MarketplaceProduct } from "@/lib/data/marketplace";
import { toGiftResult, type GiftRecommendResult } from "@/lib/gift-recommend";
import { fetchCatalogPage } from "@/lib/data/catalog-search";

// Gift AI used to read "Philadelphia Eagles Super Bowl win for my hardcore fan,
// my dad" as just "dad" and hand back the same tumbler it gives every dad.
// The specific thing -- a team, a fandom, a school -- is the whole point, so
// it is detected first, and results must actually be about it. When nothing in
// GIVIT's own picks is, we say so and send people to where it can be found
// (with ideas that are specific to it) rather than padding with generic gifts.

export type GiftTheme = {
  kind: "team" | "fandom" | "school";
  /** Shown to the person: "Philadelphia Eagles". */
  label: string;
  /** What to type into a store's search box. */
  searchBase: string;
  /** Event that was mentioned ("Super Bowl"), if any. */
  event: string | null;
  /** True when the message reads as a win / championship. */
  champion: boolean;
  /** Does this text look like it is about the theme? */
  matches: (text: string) => boolean;
};

const TEAM_DATA: Record<string, string> = {
  NFL: "Arizona|Cardinals, Atlanta|Falcons, Baltimore|Ravens, Buffalo|Bills, Carolina|Panthers, Chicago|Bears, Cincinnati|Bengals, Cleveland|Browns, Dallas|Cowboys, Denver|Broncos, Detroit|Lions, Green Bay|Packers, Houston|Texans, Indianapolis|Colts, Jacksonville|Jaguars, Kansas City|Chiefs, Las Vegas|Raiders, Los Angeles|Chargers, Los Angeles|Rams, Miami|Dolphins, Minnesota|Vikings, New England|Patriots, New Orleans|Saints, New York|Giants, New York|Jets, Philadelphia|Eagles, Pittsburgh|Steelers, San Francisco|49ers, Seattle|Seahawks, Tampa Bay|Buccaneers, Tennessee|Titans, Washington|Commanders",
  NBA: "Atlanta|Hawks, Boston|Celtics, Brooklyn|Nets, Charlotte|Hornets, Chicago|Bulls, Cleveland|Cavaliers, Dallas|Mavericks, Denver|Nuggets, Detroit|Pistons, Golden State|Warriors, Houston|Rockets, Indiana|Pacers, Los Angeles|Clippers, Los Angeles|Lakers, Memphis|Grizzlies, Miami|Heat, Milwaukee|Bucks, Minnesota|Timberwolves, New Orleans|Pelicans, New York|Knicks, Oklahoma City|Thunder, Orlando|Magic, Philadelphia|76ers, Phoenix|Suns, Portland|Trail Blazers, Sacramento|Kings, San Antonio|Spurs, Toronto|Raptors, Utah|Jazz, Washington|Wizards",
  MLB: "Arizona|Diamondbacks, Atlanta|Braves, Baltimore|Orioles, Boston|Red Sox, Chicago|Cubs, Chicago|White Sox, Cincinnati|Reds, Cleveland|Guardians, Colorado|Rockies, Detroit|Tigers, Houston|Astros, Kansas City|Royals, Los Angeles|Angels, Los Angeles|Dodgers, Miami|Marlins, Milwaukee|Brewers, Minnesota|Twins, New York|Mets, New York|Yankees, Oakland|Athletics, Philadelphia|Phillies, Pittsburgh|Pirates, San Diego|Padres, San Francisco|Giants, Seattle|Mariners, St. Louis|Cardinals, Tampa Bay|Rays, Texas|Rangers, Toronto|Blue Jays, Washington|Nationals",
  NHL: "Anaheim|Ducks, Boston|Bruins, Buffalo|Sabres, Calgary|Flames, Carolina|Hurricanes, Chicago|Blackhawks, Colorado|Avalanche, Columbus|Blue Jackets, Dallas|Stars, Detroit|Red Wings, Edmonton|Oilers, Florida|Panthers, Los Angeles|Kings, Minnesota|Wild, Montreal|Canadiens, Nashville|Predators, New Jersey|Devils, New York|Islanders, New York|Rangers, Ottawa|Senators, Philadelphia|Flyers, Pittsburgh|Penguins, San Jose|Sharks, Seattle|Kraken, St. Louis|Blues, Tampa Bay|Lightning, Toronto|Maple Leafs, Vancouver|Canucks, Vegas|Golden Knights, Washington|Capitals, Winnipeg|Jets",
};

const LEAGUE_WORDS: Record<string, RegExp> = {
  NFL: /\b(nfl|football|super ?bowl|touchdown|quarterback|jersey)\b/,
  NBA: /\b(nba|basketball|nba finals|dunk)\b/,
  MLB: /\b(mlb|baseball|world series|home run)\b/,
  NHL: /\b(nhl|hockey|stanley cup|puck)\b/,
};
const ANY_LEAGUE = /\b(nfl|nba|mlb|nhl|football|basketball|baseball|hockey|super ?bowl|world series|stanley cup|jersey|fan|team|game day|gameday)\b/;

type Team = { league: string; city: string; nick: string; nickRe: RegExp; cityRe: RegExp };
let TEAMS: Team[] | null = null;
function teams(): Team[] {
  if (TEAMS) return TEAMS;
  const out: Team[] = [];
  for (const [league, list] of Object.entries(TEAM_DATA)) {
    for (const entry of list.split(",")) {
      const [city, nick] = entry.trim().split("|") as [string, string];
      const esc = (s: string) => s.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      out.push({ league, city, nick, nickRe: new RegExp(`\\b${esc(nick)}\\b`), cityRe: new RegExp(`\\b${esc(city)}\\b`) });
    }
  }
  TEAMS = out;
  return out;
}

const FANDOMS: { label: string; re: RegExp }[] = [
  { label: "Harry Potter", re: /\bharry potter|hogwarts|gryffindor|slytherin|hufflepuff|ravenclaw\b/ },
  { label: "Star Wars", re: /\bstar wars|mandalorian|jedi\b/ },
  { label: "Marvel", re: /\bmarvel|spider-?man|avengers|iron man\b/ },
  { label: "Disney", re: /\bdisney\b/ },
  { label: "Taylor Swift", re: /\btaylor swift|swiftie/ },
  { label: "Lord of the Rings", re: /\blord of the rings|lotr|tolkien\b/ },
  { label: "Pokémon", re: /\bpok[eé]mon\b/ },
  { label: "Zelda", re: /\bzelda\b/ },
  { label: "Super Mario", re: /\bsuper mario|mario kart\b/ },
  { label: "Minecraft", re: /\bminecraft\b/ },
  { label: "Star Trek", re: /\bstar trek|trekkie\b/ },
  { label: "Doctor Who", re: /\bdoctor who\b/ },
  { label: "The Beatles", re: /\bbeatles\b/ },
  { label: "Grateful Dead", re: /\bgrateful dead|deadhead\b/ },
  { label: "Formula 1", re: /\bformula ?(1|one)|f1\b/ },
  { label: "Dungeons & Dragons", re: /\bdungeons (and|&) dragons|d&d\b/ },
  { label: "Studio Ghibli", re: /\bghibli|totoro\b/ },
  { label: "Game of Thrones", re: /\bgame of thrones\b/ },
  { label: "Stranger Things", re: /\bstranger things\b/ },
  { label: "Barbie", re: /\bbarbie\b/ },
  { label: "Hello Kitty", re: /\bhello kitty\b/ },
  { label: "Dune", re: /\bdune\b/ },
];

const SCHOOLS: { label: string; re: RegExp; terms: string[] }[] = [
  { label: "Penn State", re: /\bpenn state|nittany lions\b/, terms: ["penn state", "nittany"] },
  { label: "Ohio State", re: /\bohio state|buckeyes\b/, terms: ["ohio state", "buckeyes"] },
  { label: "Notre Dame", re: /\bnotre dame|fighting irish\b/, terms: ["notre dame", "fighting irish"] },
  { label: "Michigan Wolverines", re: /\bwolverines|university of michigan\b/, terms: ["michigan", "wolverines"] },
  { label: "Alabama Crimson Tide", re: /\bcrimson tide|alabama\b/, terms: ["alabama", "crimson tide"] },
  { label: "Clemson Tigers", re: /\bclemson\b/, terms: ["clemson"] },
  { label: "Duke Blue Devils", re: /\bblue devils\b/, terms: ["duke", "blue devils"] },
  { label: "UNC Tar Heels", re: /\btar heels|unc\b/, terms: ["tar heels", "unc"] },
  { label: "Villanova Wildcats", re: /\bvillanova\b/, terms: ["villanova"] },
  { label: "LSU Tigers", re: /\blsu\b/, terms: ["lsu"] },
  { label: "Texas Longhorns", re: /\blonghorns\b/, terms: ["longhorns"] },
  { label: "Oregon Ducks", re: /\boregon ducks\b/, terms: ["oregon ducks"] },
  { label: "Georgia Bulldogs", re: /\bgeorgia bulldogs\b/, terms: ["georgia bulldogs"] },
  { label: "UCLA Bruins", re: /\bucla|bruins\b/, terms: ["ucla"] },
  { label: "USC Trojans", re: /\busc trojans|\busc\b/, terms: ["usc", "trojans"] },
];

const EVENTS: { re: RegExp; label: string }[] = [
  { re: /\bsuper ?bowl\b/, label: "Super Bowl" },
  { re: /\bworld series\b/, label: "World Series" },
  { re: /\bstanley cup\b/, label: "Stanley Cup" },
  { re: /\bnba finals\b|\bfinals\b/, label: "NBA Finals" },
  { re: /\bworld cup\b/, label: "World Cup" },
  { re: /\bchampionship|champions?\b|\btitle\b/, label: "championship" },
];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9&+'.\s-]/g, " ").replace(/\s+/g, " ").trim();

export function detectTheme(query: string): GiftTheme | null {
  const q = norm(query);
  if (!q) return null;
  const event = EVENTS.find((e) => e.re.test(q))?.label ?? null;
  const champion = /\b(win|won|wins|winning|champs?|champions?|championships?|title|victory|victorious)\b/.test(q);

  // Teams: the nickname is what people say. Cities alone are too ambiguous
  // ("Philadelphia" could be cheesesteaks), so a nickname has to be present.
  const hits = teams().filter((t) => t.nickRe.test(q));
  if (hits.length > 0) {
    const sportsy = ANY_LEAGUE.test(q) || event !== null;
    const withCity = hits.find((t) => t.cityRe.test(q));
    const withLeague = hits.find((t) => LEAGUE_WORDS[t.league]!.test(q));
    // A lone nickname with no sports context at all ("eagles", "kings") could be anything.
    if (!withCity && !sportsy) return null;
    const known = withCity ?? withLeague ?? (hits.length === 1 ? hits[0]! : null);
    const t = known ?? hits[0]!;
    const label = known ? `${t.city} ${t.nick}` : t.nick;
    return {
      kind: "team",
      label,
      searchBase: label,
      event,
      champion,
      matches: (text) => {
        const s = text.toLowerCase();
        if (!t.nickRe.test(s)) return false;
        return t.cityRe.test(s) || LEAGUE_WORDS[t.league]!.test(s) || ANY_LEAGUE.test(s);
      },
    };
  }

  for (const f of FANDOMS) {
    if (f.re.test(q)) {
      const name = f.label.toLowerCase();
      return { kind: "fandom", label: f.label, searchBase: f.label, event: null, champion: false, matches: (text) => text.toLowerCase().includes(name) };
    }
  }
  for (const s of SCHOOLS) {
    if (s.re.test(q)) {
      return { kind: "school", label: s.label, searchBase: s.label, event: null, champion, matches: (text) => s.terms.some((term) => text.toLowerCase().includes(term)) };
    }
  }
  return null;
}

// ---- what to show -------------------------------------------------------------

export type ThemeLink = { label: string; href: string };
export type ThemeBlock = { title: string; ideas: ThemeLink[]; stores: ThemeLink[] };

const enc = encodeURIComponent;
const stores = (term: string): ThemeLink[] => [
  { label: "Etsy", href: `https://www.etsy.com/search?q=${enc(term)}` },
  { label: "eBay", href: `https://www.ebay.com/sch/i.html?_nkw=${enc(term)}` },
  { label: "Amazon", href: `https://www.amazon.com/s?k=${enc(term)}` },
  { label: "Google Shopping", href: `https://www.google.com/search?tbm=shop&q=${enc(term)}` },
];

export function buildThemeBlock(theme: GiftTheme): ThemeBlock {
  const base = theme.searchBase;
  const eventTail = theme.champion && theme.event ? ` ${theme.event} champions` : theme.champion ? " champions" : "";
  let ideaWords: string[];
  if (theme.kind === "team") {
    ideaWords = theme.champion
      ? ["champions commemorative book", "champions framed print", "champions hat", "champions locker room t-shirt", "replica championship ring", "autographed memorabilia"]
      : ["jersey", "hat", "hoodie", "framed print", "mug or tumbler", "autographed memorabilia"];
  } else if (theme.kind === "school") {
    ideaWords = ["hoodie", "hat", "framed print", "stadium blanket", "mug or tumbler", "game day gear"];
  } else {
    ideaWords = ["collectible", "poster or print", "apparel", "mug", "book", "puzzle or game"];
  }
  return {
    title: `${base}${eventTail}`.trim(),
    ideas: ideaWords.map((w) => ({
      label: w,
      href: `https://www.google.com/search?tbm=shop&q=${enc(`${base} ${w}`)}`,
    })),
    stores: stores(`${base}${eventTail}`.trim()),
  };
}

function productText(p: MarketplaceProduct) {
  return [p.name, p.brand, p.ai_summary, p.why_we_picked_it, ...p.interests, ...p.occasions].filter(Boolean).join(" ");
}

/**
 * Real items that are actually about the theme: first from GIVIT's curated
 * picks, then from the server-side catalog if it is set up. Never generic fill.
 */
export async function findThemeResults(
  theme: GiftTheme,
  curated: MarketplaceProduct[],
  opts: { budget: number | null; excludeIds: Set<string>; limit: number },
): Promise<GiftRecommendResult[]> {
  const cap = opts.budget ? opts.budget * 100 * 1.15 : Infinity;
  const reason = (what: string) => `Why this gift: it is ${what}, which is exactly what you asked for.`;
  const out: GiftRecommendResult[] = [];

  for (const product of curated) {
    if (out.length >= opts.limit) break;
    if (opts.excludeIds.has(product.id) || product.price_cents > cap) continue;
    if (!theme.matches(productText(product))) continue;
    out.push(toGiftResult(product, { matchReason: reason(`${theme.label} gear`), rankLabel: `#${out.length + 1} pick` }));
  }

  if (out.length < opts.limit) {
    const page = await fetchCatalogPage({ q: `${theme.searchBase}${theme.champion && theme.event ? ` ${theme.event}` : ""}`, sort: "best", max: opts.budget ? String(Math.round(opts.budget * 1.15)) : undefined }).catch(() => null);
    for (const row of page?.items ?? []) {
      if (out.length >= opts.limit) break;
      const id = `cat-${row.id}`;
      if (opts.excludeIds.has(id) || row.price_cents > cap) continue;
      if (!theme.matches(`${row.title} ${row.description ?? ""}`)) continue;
      out.push({
        id,
        slug: row.slug,
        name: row.title,
        price_cents: row.price_cents,
        description: row.description,
        image_url: row.image_url,
        avg_rating: row.rating,
        review_count: row.review_count,
        match_reason: reason(`${theme.label} gear`),
        gift_tags: [],
        rank_label: `#${out.length + 1} pick`,
        category_slug: row.category,
      });
    }
  }
  return out;
}

export function themeMessage(theme: GiftTheme, recipient: string | null, found: number): string {
  const who = recipient ? ` for your ${recipient}` : "";
  const about = theme.champion && theme.event ? `${theme.label} and that ${theme.event} win` : theme.label;
  if (found > 0) {
    return `Here ${found === 1 ? "is" : "are"} ${found} ${found === 1 ? "pick" : "picks"} that ${found === 1 ? "is" : "are"} actually about ${about}${who}. Want me to narrow it by budget or by what they already own?`;
  }
  return `I don't have ${theme.label} gear in GIVIT's own picks yet, and I'd rather not hand you something generic${who}. These are ideas made for ${about}, and the stores below are searching for exactly that. Tell me a budget and I'll tighten it up.`;
}
