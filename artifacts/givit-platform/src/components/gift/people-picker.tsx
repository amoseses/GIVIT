import { Gift, Plus, UserRound } from "lucide-react";

import { canonicalRelationship } from "@/lib/people/person-merge";

// Everything for choosing *who* a Gift AI search is for: the cards shown when
// the chat is empty, the suggested people who aren't saved yet, and the menu
// behind "@" and the search icon. Pure presentation; the chat owns the state.

export type PickablePerson = {
  id: string;
  name: string;
  relationship?: string | null;
  interests?: string[] | null;
  /** The soonest saved occasion, e.g. "Birthday" in 12 days. */
  next?: { label: string; days: number } | null;
  /** The best match GIVIT already has for them, worked out locally. */
  pick?: { name: string; image: string | null } | null;
};

export type PersonSuggestionOption = { key: string; label: string; prefill: string };

const SUGGESTED: PersonSuggestionOption[] = [
  { key: "mom", label: "Mom", prefill: "Gift for my mom, she loves " },
  { key: "dad", label: "Dad", prefill: "Gift for my dad, he loves " },
  { key: "partner", label: "Partner", prefill: "Gift for my partner, they love " },
  { key: "best friend", label: "Best friend", prefill: "Gift for my best friend, they love " },
  { key: "sister", label: "Sister", prefill: "Gift for my sister, she loves " },
  { key: "brother", label: "Brother", prefill: "Gift for my brother, he loves " },
  { key: "teacher", label: "Teacher", prefill: "Thank-you gift for my teacher, they love " },
  { key: "coworker", label: "Coworker", prefill: "Gift for my coworker, they love " },
];

/** The people worth suggesting: common relationships the shopper hasn't saved yet. */
export function suggestedPeople(saved: { name: string; relationship?: string | null }[]): PersonSuggestionOption[] {
  const have = new Set(saved.flatMap((p) => [canonicalRelationship(p.relationship), canonicalRelationship(p.name)]).filter(Boolean));
  return SUGGESTED.filter((s) => !have.has(canonicalRelationship(s.key)));
}

export function whenText(next: { label: string; days: number }) {
  const when = next.days === 0 ? "today" : next.days === 1 ? "tomorrow" : `in ${next.days} days`;
  return `${next.label} ${when}`;
}

function initials(name: string) {
  return name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
}

const card = "group flex w-40 shrink-0 snap-start flex-col overflow-hidden rounded-2xl border text-left transition duration-200 hover:-translate-y-0.5 sm:w-44";

export function PeopleRow({
  people,
  suggestions,
  onPick,
  onSuggest,
}: {
  people: PickablePerson[];
  suggestions: PersonSuggestionOption[];
  onPick: (person: PickablePerson) => void;
  onSuggest: (option: PersonSuggestionOption) => void;
}) {
  if (people.length === 0 && suggestions.length === 0) return null;
  return (
    <section aria-label="Who are we shopping for?" className="w-full">
      <h2 className="mb-2.5 text-center text-sm font-semibold text-givit-ink">Who are we shopping for?</h2>
      <div className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2 scrollbar-none [&>*:first-child]:ml-auto [&>*:last-child]:mr-auto">
        {people.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onPick(p)}
            className={`${card} border-border/60 bg-card hover:border-givit-ember/50 hover:shadow-md`}
          >
            <div className="relative flex h-20 items-center justify-center bg-givit-sand/60">
              {p.pick?.image ? (
                <img src={p.pick.image} alt="" loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
              ) : (
                <Gift className="h-6 w-6 text-muted-foreground/40" />
              )}
              <span className="absolute left-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-background/90 text-[10px] font-bold text-givit-ember shadow-sm">
                {initials(p.name)}
              </span>
            </div>
            <div className="flex flex-1 flex-col gap-0.5 p-2.5">
              <p className="truncate text-sm font-semibold text-givit-ink">{p.name}</p>
              <p className="truncate text-[11px] text-muted-foreground">{p.relationship || "Saved person"}</p>
              {p.next ? <p className="truncate text-[11px] font-medium text-givit-ember">{whenText(p.next)}</p> : null}
              {p.pick ? <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-muted-foreground">Top pick: {p.pick.name}</p> : null}
            </div>
          </button>
        ))}
        {suggestions.slice(0, people.length > 0 ? 4 : 6).map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => onSuggest(s)}
            className={`${card} items-center justify-center gap-1.5 border-dashed border-border bg-transparent p-4 text-center hover:border-givit-ember/60`}
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-givit-ember/10 text-givit-ember">
              <Plus className="h-4 w-4" />
            </span>
            <span className="text-sm font-semibold text-givit-ink">{s.label}</span>
            <span className="text-[11px] text-muted-foreground">Add and get ideas</span>
          </button>
        ))}
      </div>
    </section>
  );
}

/** The list behind "@" and the search icon: saved people first, then ones worth adding. */
export function PeopleMenu({
  people,
  suggestions,
  activeIndex,
  onPick,
  onSuggest,
}: {
  people: PickablePerson[];
  suggestions: PersonSuggestionOption[];
  activeIndex: number;
  onPick: (person: PickablePerson) => void;
  onSuggest: (option: PersonSuggestionOption) => void;
}) {
  if (people.length === 0 && suggestions.length === 0) {
    return <p className="px-3 py-2.5 text-xs text-muted-foreground">No one matches. Keep typing to describe someone new.</p>;
  }
  return (
    <ul role="listbox" aria-label="People" className="max-h-64 overflow-y-auto py-1">
      {people.map((p, i) => (
        <li key={p.id} role="option" aria-selected={i === activeIndex}>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onPick(p)}
            className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition ${i === activeIndex ? "bg-givit-ember/10" : "hover:bg-muted/60"}`}
          >
            <UserRound className="h-3.5 w-3.5 shrink-0 text-givit-ember" />
            <span className="min-w-0 flex-1 truncate font-medium text-givit-ink">{p.name}</span>
            <span className="shrink-0 text-[11px] text-muted-foreground">{p.next ? whenText(p.next) : p.relationship ?? ""}</span>
          </button>
        </li>
      ))}
      {suggestions.slice(0, 5).map((s, j) => {
        const i = people.length + j;
        return (
          <li key={s.key} role="option" aria-selected={i === activeIndex}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onSuggest(s)}
              className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition ${i === activeIndex ? "bg-givit-ember/10" : "hover:bg-muted/60"}`}
            >
              <Plus className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate text-muted-foreground">Add {s.label.toLowerCase()}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
