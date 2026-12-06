import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { useAuth } from "@/lib/auth/use-auth";
import { flushPendingPeople } from "@/lib/people/people-prefs";

// A guest can tell Gift AI about someone and tap "Save (sign up free)". The
// person waits on the device; the moment that browser is signed in, this
// saves them into the account, so signing up never means starting over.
export function PendingPeopleFlusher() {
  const { user } = useAuth();
  const doneFor = useRef<string | null>(null);
  useEffect(() => {
    if (!user?.id || doneFor.current === user.id) return;
    doneFor.current = user.id;
    void flushPendingPeople(user.id)
      .then((names) => {
        if (names.length > 0) toast.success(`We saved ${names.join(", ")} from your chat.`);
      })
      .catch(() => {});
  }, [user?.id]);
  return null;
}
