import { useState } from "react";
import { Link } from "wouter";
import { Check, Pencil, Sparkles, UserPlus, X } from "lucide-react";

import { describeDiff, displayName, type PersonCandidate, type PersonDiff } from "@/lib/people/person-merge";

// The inline "remember this person?" prompt Gift AI shows under a reply.
// Everything happens here in the chat: save, tweak what is about to be
// saved, or skip. Nothing sends the shopper off to the People page.
export type PersonSuggestion = {
  mode: "new" | "update";
  candidate: PersonCandidate;
  savedId?: string;
  savedName?: string;
  diff?: PersonDiff;
  state: "idle" | "saving" | "saved" | "dismissed";
  // True when it was applied without asking (the auto-update setting).
  auto?: boolean;
  undone?: boolean;
  /** The saved columns as they were before an update, so Undo can restore them. */
  previous?: Record<string, unknown>;
  /** A guest's suggestion, kept on this device until they create an account. */
  pending?: boolean;
};

type Props = {
  suggestion: PersonSuggestion;
  isGuest: boolean;
  onSaveNew: (candidate: PersonCandidate) => void;
  onApplyUpdate: () => void;
  onDismiss: () => void;
  onUndo: () => void;
  /** Next steps once someone has been added. */
  onSaveBirthday: (date: string) => Promise<boolean>;
  onAddInterests: (name: string) => void;
};

function summary(c: PersonCandidate) {
  return [
    c.relationship && c.name ? c.relationship : null,
    c.interests.length ? c.interests.join(", ") : null,
    c.avoid.length ? `avoid ${c.avoid.join(", ")}` : null,
    c.budgetCents ? `under $${Math.round(c.budgetCents / 100)}` : null,
  ].filter(Boolean).join(" · ");
}

const pill = "inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";
const primary = `${pill} bg-givit-ember text-white hover:bg-givit-ember-hover`;
const quiet = `${pill} bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground`;

export function PersonSuggestionCard({ suggestion, isGuest, onSaveNew, onApplyUpdate, onDismiss, onUndo, onSaveBirthday, onAddInterests }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<PersonCandidate>(suggestion.candidate);
  const [birthday, setBirthday] = useState("");
  const [dateState, setDateState] = useState<"idle" | "saving" | "saved">("idle");

  if (suggestion.state === "dismissed") return null;

  // Done states first: one calm line, with Undo where something was changed.
  if (suggestion.state === "saved") {
    if (suggestion.mode === "update") {
      return (
        <p className="flex w-fit max-w-[85%] flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-border/50 bg-muted/30 px-3 py-2 text-xs text-muted-foreground" role="status">
          <Check className="h-3.5 w-3.5 text-givit-ember" />
          {suggestion.undone ? (
            <span>Change to {suggestion.savedName} undone.</span>
          ) : (
            <>
              <span>
                {suggestion.auto ? "Updated" : "Saved to"} <strong className="font-semibold text-foreground">{suggestion.savedName}</strong>
                {suggestion.diff ? `: ${describeDiff(suggestion.diff)}` : ""}
              </span>
              <button type="button" onClick={onUndo} className="font-semibold text-givit-ember hover:underline">Undo</button>
            </>
          )}
        </p>
      );
    }
    const name = suggestion.savedName ?? displayName(suggestion.candidate);
    // Added for real: carry on with the two things that make GIVIT useful for
    // them, a date to remind you about and what they love.
    if (!suggestion.pending) {
      return (
        <div className="w-fit max-w-full rounded-xl border border-border/50 bg-muted/30 px-3.5 py-3 text-xs text-muted-foreground sm:max-w-[85%]" role="status">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Check className="h-3.5 w-3.5 text-givit-ember" />
            <span><strong className="font-semibold text-foreground">{name}</strong> is in My People.</span>
            <Link href="/people" className="font-semibold text-givit-ember hover:underline">View</Link>
          </p>
          {dateState === "saved" ? (
            <p className="mt-2">Birthday saved. I'll remind you ahead of it.</p>
          ) : (
            <form
              className="mt-2.5 flex flex-wrap items-center gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!birthday) return;
                setDateState("saving");
                setDateState((await onSaveBirthday(birthday)) ? "saved" : "idle");
              }}
            >
              <label className="flex flex-wrap items-center gap-2">
                When's their birthday?
                <input type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} className="h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground outline-none focus:ring-2 focus:ring-givit-ember/20" />
              </label>
              <button type="submit" disabled={!birthday || dateState === "saving"} className={primary}>{dateState === "saving" ? "Saving…" : "Remind me"}</button>
            </form>
          )}
          {suggestion.candidate.interests.length === 0 && (
            <button type="button" onClick={() => onAddInterests(name)} className={`${quiet} mt-2.5`}>
              <Pencil className="h-3 w-3" /> Add what they love
            </button>
          )}
        </div>
      );
    }
    return (
      <p className="flex w-fit max-w-[90%] flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-border/50 bg-muted/30 px-3 py-2 text-xs text-muted-foreground" role="status">
        <Check className="h-3.5 w-3.5 text-givit-ember" />
        {suggestion.pending ? (
          <>
            <span>Noted <strong className="font-semibold text-foreground">{name}</strong>. Create a free account to keep them.</span>
            <Link href="/signup" className="font-semibold text-givit-ember hover:underline">Sign up</Link>
          </>
        ) : (
          <>
            <span><strong className="font-semibold text-foreground">{name}</strong> saved to your people.</span>
            <Link href="/people" className="font-semibold text-givit-ember hover:underline">View</Link>
          </>
        )}
      </p>
    );
  }

  const busy = suggestion.state === "saving";

  if (suggestion.mode === "update" && suggestion.diff) {
    return (
      <div className="flex w-fit max-w-[90%] flex-wrap items-center gap-2 rounded-xl border border-givit-ember/25 bg-givit-ember/5 px-3 py-2 text-xs">
        <Sparkles className="h-3.5 w-3.5 shrink-0 text-givit-ember" />
        <span className="text-muted-foreground">
          Update <strong className="font-semibold text-foreground">{suggestion.savedName}</strong>: {describeDiff(suggestion.diff)}
        </span>
        <button type="button" disabled={busy} onClick={onApplyUpdate} className={primary}>Update</button>
        <button type="button" onClick={onDismiss} aria-label="Dismiss" className="rounded-full p-1 text-muted-foreground transition hover:bg-muted hover:text-foreground">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  const removeChip = (field: "interests" | "avoid", term: string) =>
    setDraft((d) => ({ ...d, [field]: d[field].filter((t) => t !== term) }));

  return (
    <div className="w-fit max-w-full rounded-xl border border-givit-ember/25 bg-givit-ember/5 px-3.5 py-3 text-xs sm:max-w-[85%]">
      <div className="flex items-start gap-2">
        <UserPlus className="mt-0.5 h-3.5 w-3.5 shrink-0 text-givit-ember" />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">
            Add {displayName(editing ? draft : suggestion.candidate)} to My People?
          </p>
          {!editing && <p className="mt-0.5 leading-relaxed text-muted-foreground">{summary(suggestion.candidate) || "GIVIT will remember them for next time."}</p>}
        </div>
      </div>

      {editing && (
        <div className="mt-3 space-y-2.5">
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-muted-foreground">
              Name
              <input
                value={draft.name ?? ""}
                onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value.slice(0, 40) || null }))}
                placeholder={displayName(suggestion.candidate)}
                className="h-8 rounded-md border border-border bg-background px-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-givit-ember/20"
              />
            </label>
            <label className="flex flex-col gap-1 text-muted-foreground">
              Relationship
              <input
                value={draft.relationship ?? ""}
                onChange={(e) => setDraft((d) => ({ ...d, relationship: e.target.value.slice(0, 30) || null }))}
                placeholder="sister, friend..."
                className="h-8 rounded-md border border-border bg-background px-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-givit-ember/20"
              />
            </label>
          </div>
          {([["interests", "Loves"], ["avoid", "Avoid"]] as const).map(([field, label]) =>
            draft[field].length > 0 ? (
              <div key={field} className="flex flex-wrap items-center gap-1.5">
                <span className="text-muted-foreground">{label}</span>
                {draft[field].map((term) => (
                  <span key={term} className="inline-flex items-center gap-1 rounded-full bg-background px-2.5 py-1 text-foreground ring-1 ring-border">
                    {term}
                    <button type="button" onClick={() => removeChip(field, term)} aria-label={`Remove ${term}`} className="text-muted-foreground hover:text-foreground">
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            ) : null,
          )}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {isGuest ? (
          <button type="button" disabled={busy} onClick={() => onSaveNew(editing ? draft : suggestion.candidate)} className={primary}>
            Add (sign up free)
          </button>
        ) : (
          <button type="button" disabled={busy} onClick={() => onSaveNew(editing ? draft : suggestion.candidate)} className={primary}>
            {busy ? "Adding…" : "Add to My People"}
          </button>
        )}
        {!editing && (
          <button type="button" onClick={() => { setDraft(suggestion.candidate); setEditing(true); }} className={quiet}>
            <Pencil className="h-3 w-3" /> Edit
          </button>
        )}
        <button type="button" onClick={editing ? () => setEditing(false) : onDismiss} className={quiet}>
          {editing ? "Cancel" : "Not now"}
        </button>
      </div>
    </div>
  );
}
