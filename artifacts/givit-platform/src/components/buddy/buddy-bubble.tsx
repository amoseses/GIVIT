import { X } from "lucide-react";
import type { BuddyLine } from "./buddy-lines";

type Props = {
  line: BuddyLine | null;
  /** Dots instead of text while Gift AI is working. */
  thinking?: boolean;
  /** Which way the bubble's tail points; follows which side of the screen Tag is on. */
  align: "left" | "right";
  onAction: (line: BuddyLine) => void;
  onDismiss: (line: BuddyLine) => void;
};

// One speech bubble, announced politely to screen readers. It never takes
// focus; the buttons inside are reachable by tab like anything else.
export function BuddyBubble({ line, thinking, align, onAction, onDismiss }: Props) {
  const visible = Boolean(line) || thinking;
  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-none absolute bottom-full mb-2 w-max max-w-[15rem] ${align === "right" ? "right-0" : "left-0"}`}
    >
      {visible && (
        <div className="buddy-bubble pointer-events-auto relative rounded-2xl border border-border bg-card px-3.5 py-2.5 pr-8 text-left text-xs leading-snug text-foreground shadow-xl">
          {thinking && !line ? (
            <span className="flex h-4 items-center gap-1" aria-label="Tag is thinking">
              <i className="buddy-dot" /><i className="buddy-dot" style={{ animationDelay: "150ms" }} /><i className="buddy-dot" style={{ animationDelay: "300ms" }} />
            </span>
          ) : line ? (
            <>
              <p className="font-medium">{line.text}</p>
              {line.action ? (
                <button
                  type="button"
                  onClick={() => onAction(line)}
                  className="mt-1.5 inline-flex h-6 items-center rounded-full bg-givit-ember px-2.5 text-[11px] font-semibold text-white transition hover:bg-givit-ember-hover"
                >
                  {line.action.label}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => onDismiss(line)}
                aria-label="Dismiss"
                className="absolute right-1.5 top-1.5 rounded-full p-1 text-muted-foreground transition hover:bg-muted hover:text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            </>
          ) : null}
          <span
            aria-hidden="true"
            className={`absolute -bottom-1.5 h-3 w-3 rotate-45 border-b border-r border-border bg-card ${align === "right" ? "right-6" : "left-6"}`}
          />
        </div>
      )}
    </div>
  );
}
