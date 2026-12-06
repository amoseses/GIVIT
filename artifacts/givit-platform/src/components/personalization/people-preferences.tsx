import { useState } from "react";

import { Switch } from "@/components/ui/switch";
import { getAutoUpdatePeople, setAutoUpdatePeople } from "@/lib/people/people-prefs";
import { isBuddyHidden, readBuddyPrefs, writeBuddyPrefs } from "@/components/buddy/buddy-events";

// Account-level switches for how GIVIT looks after the people you shop for.
export function PeoplePreferences() {
  const [autoUpdate, setAutoUpdate] = useState(getAutoUpdatePeople);
  const [tagOn, setTagOn] = useState(() => !isBuddyHidden(readBuddyPrefs()));
  const [tagQuiet, setTagQuiet] = useState(() => readBuddyPrefs().quiet);
  return (
    <div className="space-y-6">
    <div className="flex items-start justify-between gap-6">
      <div className="max-w-xl">
        <p className="text-sm font-medium text-givit-ink">Keep my people updated automatically</p>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          When you tell Gift AI something new about someone you've already saved, like a new interest or something to avoid, GIVIT adds it for you and lets you undo it. New people are always your call.
        </p>
      </div>
      <Switch
        checked={autoUpdate}
        onCheckedChange={(on) => { setAutoUpdate(on); setAutoUpdatePeople(on); }}
        aria-label="Keep my people updated automatically"
      />
    </div>
    <div className="flex items-start justify-between gap-6">
      <div className="max-w-xl">
        <p className="text-sm font-medium text-givit-ink">Show Tag, the gift buddy</p>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          Tag sits in the corner of every page and opens Gift AI when you tap him. You can also press / or Ctrl+K anywhere.
        </p>
        <label className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            checked={tagQuiet}
            onChange={(e) => { setTagQuiet(e.target.checked); writeBuddyPrefs({ quiet: e.target.checked }); }}
            className="h-4 w-4 accent-[var(--givit-ember)]"
          />
          Quiet mode: no walking around or speech bubbles
        </label>
      </div>
      <Switch
        checked={tagOn}
        onCheckedChange={(on) => { setTagOn(on); writeBuddyPrefs(on ? { hidden: false, hiddenUntil: 0 } : { hidden: true }); }}
        aria-label="Show Tag, the gift buddy"
      />
    </div>
    </div>
  );
}
