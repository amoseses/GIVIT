// Pure helpers for "Gift AI noticed a person": turn what someone typed into a
// candidate, decide whether it is someone already saved, work out what is
// genuinely new, and build the record or patch to write. No imports and no
// side effects, so the rules are easy to reason about (and to test).
//
// The standing rules, which the callers depend on:
//   - never overwrite something the user already saved (only fill blanks,
//     and add to lists);
//   - never guess: a fact only counts if the user actually said it;
//   - never match on a fuzzy name -- an exact name, or one unambiguous
//     relationship, or it is treated as a new person.

export type PersonCandidate = {
  name: string | null;
  relationship: string | null;
  interests: string[];
  avoid: string[];
  budgetCents: number | null;
  age: string | null;
};

export type SavedPerson = {
  id: string;
  name: string;
  relationship?: string | null;
  interests?: string[] | null;
  avoid_terms?: string[] | null;
  default_budget_cents?: number | null;
  notes?: string | null;
};

export type PersonDiff = {
  addInterests: string[];
  addAvoid: string[];
  setRelationship: string | null;
  setBudgetCents: number | null;
};

export type PersonMatch =
  | { type: "match"; person: SavedPerson }
  | { type: "new" }
  | { type: "ambiguous" };

// Longest first so "best friend" is found before "friend".
const RELATIONSHIPS = [
  "mother-in-law", "mother in law", "father-in-law", "father in law",
  "brother-in-law", "brother in law", "sister-in-law", "sister in law",
  "best friend", "girlfriend", "boyfriend", "grandmother", "grandfather", "stepmom", "stepdad",
  "godmother", "godfather", "coworker", "roommate", "neighbor", "daughter", "nephew",
  "teacher", "student", "husband", "partner", "fiancee", "fiance", "employee", "mentor",
  "grandma", "grandpa", "brother", "sister", "cousin", "friend", "mother", "father", "uncle",
  "niece", "wife", "boss", "aunt", "mom", "dad", "mum", "son",
].sort((a, b) => b.length - a.length);

// Different words for the same person, so "mom" on file matches "mother" typed.
const SYNONYMS: Record<string, string> = {
  mother: "mom", mum: "mom", father: "dad", grandmother: "grandma", grandfather: "grandpa",
  fiancee: "fiance", girlfriend: "partner", boyfriend: "partner",
};

const NOT_NAMES = new Set([
  "someone", "somebody", "anyone", "them", "him", "her", "me", "my", "a", "an", "the", "our",
  "not", "none", "flexible", "specified", "unknown", "friend", "family", "gift", "present",
]);

export function canonicalRelationship(value: string | null | undefined): string | null {
  const v = (value ?? "").trim().toLowerCase().replace(/^(my|our|a|an|the)\s+/, "");
  if (!v) return null;
  const hit = RELATIONSHIPS.find((r) => v === r);
  return hit ? SYNONYMS[hit] ?? hit : null;
}

function titleCase(s: string) {
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}

const key = (s: string) => {
  const k = s.trim().toLowerCase().replace(/[^a-z0-9' ]+/g, "").replace(/\s+/g, " ");
  return k.length > 3 && k.endsWith("s") ? k.slice(0, -1) : k;
};

/** "sister Emma" -> { relationship: "sister", name: "Emma" }; "mom" -> { relationship: "mom" }; "Jake" -> { name: "Jake" }. */
export function parseRecipientPhrase(raw: string | null | undefined): { name: string | null; relationship: string | null } {
  const empty = { name: null, relationship: null };
  const text = (raw ?? "").trim().replace(/^(?:my|our|a|an|the)\s+/i, "").replace(/['’]s$/i, "");
  if (!text || /not specified/i.test(text)) return empty;
  const lower = text.toLowerCase();
  const rel = RELATIONSHIPS.find((r) => lower === r || lower.startsWith(`${r} `) || lower.endsWith(` ${r}`));
  let rest = text;
  if (rel) {
    const at = lower.indexOf(rel);
    rest = `${text.slice(0, at)} ${text.slice(at + rel.length)}`.trim();
  }
  const words = rest.split(/\s+/).filter(Boolean);
  const looksLikeName =
    words.length > 0 &&
    words.length <= 2 &&
    words.every((w) => /^[A-Z][a-zA-Z'’-]{1,24}$/.test(w) && !NOT_NAMES.has(w.toLowerCase()));
  return {
    name: looksLikeName ? words.join(" ") : null,
    relationship: rel ? SYNONYMS[rel] ?? rel : null,
  };
}

const NOISE = /^(?:not specified|none(?: listed)?|flexible|n\/a|nothing|balanced)$/i;

export function splitTerms(value: string | null | undefined): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of (value ?? "").split(/,|;|\/|&|\band\b/i)) {
    const term = part.trim().replace(/^(?:to|the|a|an|all things|anything|lots of|really|also)\s+/i, "").replace(/[.!?]+$/, "").trim();
    if (term.length < 3 || term.length > 40 || term.split(/\s+/).length > 4 || NOISE.test(term)) continue;
    const k = key(term);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(term);
    if (out.length >= 8) break;
  }
  return out;
}

const CUT = /\b(?:avoid(?:ing)?|but\s+not|without|under|budget|up\s+to|max(?:imum)?|dislikes?|hates?|allergic)\b|\$\d/i;

function cutAtStop(value: string) {
  const m = value.search(CUT);
  return m >= 0 ? value.slice(0, m) : value;
}

function dollarsToCents(text: string): number | null {
  const m = text.match(/\$\s?(\d{1,5})(?:\.\d{1,2})?|(\d{1,5})\s*(?:dollars?|bucks?)|\b(?:under|up to|max(?:imum)?|budget(?:\s+of)?)[:\s]*\$?\s?(\d{1,5})/i);
  const n = m ? Number.parseInt(m[1] ?? m[2] ?? m[3] ?? "", 10) : NaN;
  return Number.isFinite(n) && n > 0 && n < 10000 ? n * 100 : null;
}

function labelled(text: string, label: string) {
  const m = text.match(new RegExp(`(?:^|\\.\\s+)${label}:\\s*(.*?)(?=\\.\\s+[A-Z][a-z]+:|$)`, "s"));
  return m?.[1]?.trim() ?? "";
}

// ---- spotting a name -----------------------------------------------------
// Words that sit where a name could and are not one.
const NOT_A_FIRST_NAME = new Set([
  ...NOT_NAMES, ...RELATIONSHIPS,
  "is", "was", "who", "he", "she", "they", "his", "their", "and", "or", "for", "with", "into", "of", "to", "in", "on", "at",
  "loves", "love", "likes", "like", "enjoys", "has", "have", "had", "turns", "turning", "wants", "needs", "just", "really",
  "also", "will", "got", "gets", "recently", "never", "always", "absolutely", "totally", "adores", "hates", "collects",
  "plays", "graduated", "graduating", "retiring", "retired", "moved", "started", "getting", "having", "being", "does",
  "christmas", "xmas", "birthday", "bday", "graduation", "wedding", "anniversary", "valentine", "valentines", "easter",
  "halloween", "thanksgiving", "hanukkah", "diwali", "retirement", "housewarming", "secret", "santa", "new", "year",
  "mother's", "father's", "mothers", "fathers", "day", "holiday", "holidays",
  "january", "february", "march", "april", "june", "july", "august", "september", "october", "november", "december",
  "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "tomorrow", "today", "next",
  "i", "this", "that", "these", "those", "something", "anything", "everything", "gifts", "idea", "ideas", "under", "around",
  "about", "each", "everyone", "everybody", "people", "couple", "family", "baby", "dog", "cat", "kids", "girls", "boys",
  "men", "women", "guy", "girl", "man", "woman", "someone's", "myself", "work", "office", "school", "home", "fun", "free",
  "amazon", "etsy", "target", "lego", "apple", "nintendo", "disney", "marvel", "gift", "hi", "hey", "hello", "please", "thanks",
]);

function asName(raw: string | undefined): string | null {
  const word = (raw ?? "").replace(/['’]s$/i, "").trim();
  if (!/^[A-Za-z][A-Za-z'’-]{1,20}$/.test(word)) return null;
  if (NOT_A_FIRST_NAME.has(word.toLowerCase())) return null;
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/**
 * The first person's name this message mentions, if it clearly mentions one:
 * "my sister Emma", "for Jake", "named priya", "Sam loves chess",
 * "Nina's birthday". Lowercase names only count in the unmistakable shapes.
 */
export function findNameInMessage(text: string): { name: string; relationship: string | null } | null {
  const rels = RELATIONSHIPS.join("|");
  const after = "(?=\\s*(?:,|\\.|!|\\?|$|\\bwho\\b|\\bis\\b|\\bloves?\\b|\\blikes?\\b|\\benjoys?\\b|\\bhas\\b|\\bturns\\b|\\bturning\\b|\\band\\b|\\bunder\\b|\\$|['’]s\\b))";
  const mine = text.match(new RegExp(`\\b(?:my|our)\\s+(${rels})\\s*,?\\s+([A-Za-z][A-Za-z'’-]{1,20}?)${after}`, "i"));
  const fromMine = asName(mine?.[2]);
  if (mine && fromMine) {
    const rel = mine[1]!.toLowerCase();
    return { name: fromMine, relationship: SYNONYMS[rel] ?? rel };
  }
  const patterns: RegExp[] = [
    /\b(?:named|called)\s+([A-Za-z][A-Za-z'’-]{1,20})\b/i,
    /\b(?:[Ff]or|[Ss]hopping for|[Gg]ift to)\s+([A-Z][a-z'’-]{1,20})\b/,
    /\bfor\s+([a-z][a-z'-]{2,20})\s*,?\s+(?:who|he|she|they)\b/,
    /(?:^|[.!?]\s+)([A-Z][a-z'’-]{1,20})\s+(?:loves|likes|enjoys|is into|is turning|turns|wants|collects|is obsessed)\b/,
    /\b([A-Za-z][a-z'-]{2,20})['’]s\s+(?:birthday|bday|graduation|wedding|anniversary|retirement)\b/,
  ];
  for (const pattern of patterns) {
    const name = asName(text.match(pattern)?.[1]);
    if (name) return { name, relationship: null };
  }
  return null;
}

/**
 * What this one message says about a person. `who` is the chat's running idea of
 * who the conversation is about (a name, a relationship, or null); the facts
 * come only from this message, so someone's interests never get attached to a
 * different person mentioned later.
 */
export function candidateFromMessage(text: string, who: string | null): PersonCandidate | null {
  const isBrief = /^Recipient:\s/.test(text.trim());
  let phrase = who;
  let interests: string[] = [];
  let avoid: string[] = [];
  let budgetCents: number | null = null;
  let age: string | null = null;
  let briefRelationship: string | null = null;

  if (isBrief) {
    phrase = labelled(text, "Recipient") || who;
    briefRelationship = canonicalRelationship(labelled(text, "Relationship"));
    interests = splitTerms(labelled(text, "Interests"));
    avoid = splitTerms(labelled(text, "Avoid"));
    budgetCents = dollarsToCents(`$${(labelled(text, "Budget").match(/\d+/) ?? [""])[0]}`);
    const ageText = labelled(text, "Age");
    age = ageText && !NOISE.test(ageText) && !/not specified/i.test(ageText) ? ageText : null;
  } else {
    const interestMatch = text.match(/\b(?:interests?\s*[:\-]|(?:loves?|likes?|enjoys?|is into|are into|into|obsessed with|passionate about|collects?)\s+)([^.;!?]+)/i);
    if (interestMatch?.[1]) interests = splitTerms(cutAtStop(interestMatch[1]));
    const avoidMatch = text.match(/\b(?:avoid(?:ing)?|dislikes?|hates?|doesn'?t (?:like|want)|not a fan of|allergic to)\s*[:\s]\s*([^.;!?]+)/i);
    if (avoidMatch?.[1]) avoid = splitTerms(cutAtStop(avoidMatch[1]));
    budgetCents = dollarsToCents(text);
    const ageMatch = text.match(/\b(\d{1,2})\s*(?:years? old|yo|y\/o)\b|\bturning (\d{1,2})\b/i);
    age = ageMatch ? (ageMatch[1] ?? ageMatch[2] ?? null) : null;
  }

  let parsed = parseRecipientPhrase(phrase);
  // A name said in this message wins over the conversation's running idea of
  // who it is about, and only takes a relationship said alongside it.
  const named = isBrief ? null : findNameInMessage(text);
  if (named) {
    const lower = text.toLowerCase();
    const said = RELATIONSHIPS.find((r) => new RegExp(`\\b${r}\\b`).test(lower));
    const carried = parsed.name?.toLowerCase() === named.name.toLowerCase() ? parsed.relationship : null;
    parsed = { name: named.name, relationship: named.relationship ?? (said ? SYNONYMS[said] ?? said : null) ?? carried };
  }
  const relationship = parsed.relationship ?? briefRelationship;
  if (!parsed.name && !relationship) return null;
  // A name, or at least one real fact, is what makes it worth remembering;
  // a bare "gift for my friend" is not.
  if (!parsed.name && interests.length === 0 && avoid.length === 0) return null;
  return { name: parsed.name, relationship, interests, avoid, budgetCents, age };
}

export function matchPerson(c: PersonCandidate, saved: SavedPerson[]): PersonMatch {
  if (c.name) {
    const wanted = c.name.trim().toLowerCase();
    const hit = saved.find((p) => p.name.trim().toLowerCase() === wanted);
    if (hit) return { type: "match", person: hit };
    // "Emma" when "Emma Smith" is saved: not sure enough to write to, but
    // certainly not worth offering to add a second one.
    return saved.some((p) => p.name.trim().toLowerCase().split(/\s+/)[0] === wanted) ? { type: "ambiguous" } : { type: "new" };
  }
  const rel = canonicalRelationship(c.relationship);
  if (!rel) return { type: "new" };
  const hits = saved.filter((p) => canonicalRelationship(p.relationship) === rel || canonicalRelationship(p.name) === rel);
  if (hits.length === 1) return { type: "match", person: hits[0]! };
  return hits.length > 1 ? { type: "ambiguous" } : { type: "new" };
}

/** Only what is new relative to the saved person; null when there is nothing to add. */
export function diffPerson(saved: SavedPerson, c: PersonCandidate): PersonDiff | null {
  const have = new Set((saved.interests ?? []).map(key));
  const haveAvoid = new Set((saved.avoid_terms ?? []).map(key));
  const diff: PersonDiff = {
    addInterests: c.interests.filter((t) => !have.has(key(t))),
    addAvoid: c.avoid.filter((t) => !haveAvoid.has(key(t))),
    setRelationship: !saved.relationship?.trim() && c.relationship ? c.relationship : null,
    setBudgetCents: !saved.default_budget_cents && c.budgetCents ? c.budgetCents : null,
  };
  const empty = diff.addInterests.length === 0 && diff.addAvoid.length === 0 && !diff.setRelationship && !diff.setBudgetCents;
  return empty ? null : diff;
}

export function describeDiff(d: PersonDiff): string {
  return [
    ...d.addInterests.map((t) => `+ ${t}`),
    ...d.addAvoid.map((t) => `avoid ${t}`),
    d.setRelationship ? `is their ${d.setRelationship}` : "",
    d.setBudgetCents ? `budget $${Math.round(d.setBudgetCents / 100)}` : "",
  ].filter(Boolean).join(", ");
}

function shortDate(now: Date) {
  return now.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** The columns to write for an update. Lists are unions (saved order first); notes are appended, never replaced. */
export function applyDiff(saved: SavedPerson, d: PersonDiff, now: Date = new Date()): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  if (d.addInterests.length) patch.interests = [...(saved.interests ?? []), ...d.addInterests];
  if (d.addAvoid.length) patch.avoid_terms = [...(saved.avoid_terms ?? []), ...d.addAvoid];
  if (d.setRelationship) patch.relationship = d.setRelationship;
  if (d.setBudgetCents) patch.default_budget_cents = d.setBudgetCents;
  const facts = [
    d.addInterests.length ? `into ${d.addInterests.join(", ")}` : "",
    d.addAvoid.length ? `avoid ${d.addAvoid.join(", ")}` : "",
  ].filter(Boolean).join("; ");
  if (facts) patch.notes = [saved.notes?.trim(), `${shortDate(now)}: ${facts}`].filter(Boolean).join("\n").slice(-2000);
  return patch;
}

export function displayName(c: PersonCandidate): string {
  return c.name ?? (c.relationship ? titleCase(c.relationship) : "Someone");
}

/** The record for a brand-new person. Only fields the user actually gave are included. */
export function newPersonRecord(c: PersonCandidate, userId: string, now: Date = new Date()): Record<string, unknown> {
  const rec: Record<string, unknown> = { user_id: userId, name: displayName(c) };
  if (c.relationship) rec.relationship = c.relationship;
  if (c.interests.length) rec.interests = c.interests;
  if (c.avoid.length) rec.avoid_terms = c.avoid;
  if (c.budgetCents) rec.default_budget_cents = c.budgetCents;
  const notes = [c.age ? `Age: ${c.age}` : "", `${shortDate(now)}: added from Gift AI chat`].filter(Boolean).join("\n");
  rec.notes = notes;
  return rec;
}
