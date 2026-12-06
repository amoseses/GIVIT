import { getGiftRecipients, saveGiftRecipient } from "@/lib/supabase/db";
import { applyDiff, diffPerson, matchPerson, newPersonRecord, type PersonCandidate, type SavedPerson } from "@/lib/people/person-merge";

// "Keep my people updated automatically": on by default, kept on this
// device (a profiles column would need a migration for one boolean).
const AUTO_UPDATE_KEY = "givit:auto-update-people";
export const AUTO_UPDATE_EVENT = "givit:auto-update-people-changed";

export function getAutoUpdatePeople(): boolean {
  try {
    return window.localStorage.getItem(AUTO_UPDATE_KEY) !== "0";
  } catch {
    return true;
  }
}

export function setAutoUpdatePeople(on: boolean) {
  try {
    window.localStorage.setItem(AUTO_UPDATE_KEY, on ? "1" : "0");
    window.dispatchEvent(new Event(AUTO_UPDATE_EVENT));
  } catch {
    /* storage unavailable: the default (on) simply stays */
  }
}

// People mentioned in a chat by someone who isn't signed in yet. Kept on the
// device until they sign up or log in, then saved by flushPendingPeople().
const PENDING_KEY = "givit:pending-people";

export function readPendingPeople(): PersonCandidate[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(PENDING_KEY) ?? "[]");
    return Array.isArray(raw) ? (raw as PersonCandidate[]) : [];
  } catch {
    return [];
  }
}

export function addPendingPerson(c: PersonCandidate) {
  try {
    const rest = readPendingPeople().filter((p) => (p.name ?? p.relationship) !== (c.name ?? c.relationship));
    window.localStorage.setItem(PENDING_KEY, JSON.stringify([...rest, c].slice(-10)));
  } catch {
    /* storage unavailable: nothing to keep */
  }
}

/** Saves everyone waiting on this device into the account; returns the display names saved. */
export async function flushPendingPeople(userId: string): Promise<string[]> {
  const pending = readPendingPeople();
  if (pending.length === 0) return [];
  // Clear first: if a save fails halfway we would rather lose a suggestion
  // than save the same person twice on the next page load.
  try { window.localStorage.removeItem(PENDING_KEY); } catch { /* ignore */ }
  const saved: string[] = [];
  let existing = (await getGiftRecipients(userId).catch(() => [])) as SavedPerson[];
  for (const c of pending) {
    const match = matchPerson(c, existing);
    if (match.type === "ambiguous") continue;
    if (match.type === "match") {
      const diff = diffPerson(match.person, c);
      if (!diff) continue;
      const { error } = await saveGiftRecipient({ id: match.person.id, user_id: userId, name: match.person.name, ...applyDiff(match.person, diff) });
      if (!error) saved.push(match.person.name);
      continue;
    }
    const record = newPersonRecord(c, userId);
    const { data, error } = await saveGiftRecipient(record);
    if (!error && data) {
      saved.push(String(record.name));
      existing = [...existing, data as SavedPerson];
    }
  }
  return saved;
}
