import { useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, MessageCircle, MessageCircleOff, X } from "lucide-react";
import { GiftFinderChat } from "@/components/gift/gift-finder-chat";
import { Drawer, DrawerContent, DrawerTitle, DrawerDescription } from "@/components/ui/drawer";
import { BuddyCharacter, type TagOutfit } from "./buddy-character";
import { PANEL_MARGIN, PANEL_WIDTH, bubblesOn, panelHeight, setBubbles, type BuddyOpenDetail } from "./buddy-events";

// Tag's chat. The same GiftFinderChat as /gift (never a fork), in its
// single-column "panel" variant: people row, save cards, savings tags and the
// member lock all come along. Desktop: a card anchored above Tag.
// Mobile: a bottom sheet.

type Props = {
  open: boolean;
  mobile: boolean;
  detail: BuddyOpenDetail;
  /** Bumps when a new "open" arrives while already open, so the prefill is applied again. */
  openKey: number;
  outfit: TagOutfit;
  onClose: () => void;
  onExpand: () => void;
  onLoadingChange: (loading: boolean) => void;
};

function Body({ detail, openKey, outfit, onClose, onExpand, onLoadingChange, mobile }: Omit<Props, "open">) {
  const { product, personName } = detail;
  const [bubbles, setBubblesShown] = useState(bubblesOn);
  const chips = useMemo(() => {
    if (!product) return [];
    const list = [
      { label: "Find something like this but better", prompt: `Find something like "${product.name}" but better${product.priceLabel ? ` and around ${product.priceLabel}` : ""}` },
      { label: "Find it cheaper", prompt: `Find "${product.name}" cheaper, or a close match that costs less` },
    ];
    if (personName) list.splice(1, 0, { label: `Good gift for ${personName}?`, prompt: `Is "${product.name}" a good gift for ${personName}? Say why or why not, and suggest alternatives if not.` });
    return list;
  }, [product, personName]);

  // The prefill is sent once, as the chat mounts.
  const initialQuery = detail.prefill?.trim() || undefined;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b border-border/50 px-3 py-2">
        <BuddyCharacter size={28} outfit={outfit} mood="idle" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-tight text-foreground">Tag</p>
          <p className="truncate text-[11px] leading-tight text-muted-foreground">GIVIT's gift finder</p>
        </div>
        <button
          type="button"
          onClick={() => { setBubbles(!bubbles); setBubblesShown(!bubbles); }}
          aria-pressed={bubbles}
          aria-label={bubbles ? "Turn speech bubbles off" : "Turn speech bubbles on"}
          title={bubbles ? "Speech bubbles are on" : "Speech bubbles are off"}
          className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"
        >
          {bubbles ? <MessageCircle className="h-4 w-4" /> : <MessageCircleOff className="h-4 w-4" />}
        </button>
        <button type="button" onClick={onExpand} className="inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground">
          <Maximize2 className="h-3.5 w-3.5" /> Expand
        </button>
        {!mobile && (
          <button type="button" onClick={onClose} aria-label="Close Tag" className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {product && (
        <div className="flex shrink-0 items-center gap-2 border-b border-border/40 bg-muted/30 px-3 py-2 text-xs">
          {product.image ? <img src={product.image} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" /> : null}
          <p className="line-clamp-2 min-w-0 flex-1 font-medium text-foreground">{product.name}</p>
          {product.priceLabel ? <span className="shrink-0 font-semibold text-givit-ember">{product.priceLabel}</span> : null}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-hidden p-2.5">
        <GiftFinderChat
          key={openKey}
          variant="panel"
          persistKey="tag"
          initialQuery={initialQuery}
          initialPersonId={detail.personId}
          contextChips={chips}
          onLoadingChange={onLoadingChange}
        />
      </div>
    </div>
  );
}

export default function BuddyPanel(props: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const { open, mobile, onClose } = props;

  // Esc closes; Tab stays inside the panel while it is open.
  useEffect(() => {
    if (!open || mobile) return;
    const root = ref.current;
    root?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); onClose(); return; }
      if (e.key !== "Tab" || !root) return;
      const items = Array.from(root.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])')).filter((el) => el.offsetParent !== null);
      if (items.length === 0) return;
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === root)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, mobile, onClose]);

  if (mobile) {
    return (
      <Drawer open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
        <DrawerContent className="h-[88dvh] max-h-[88dvh]" data-buddy-panel>
          <DrawerTitle className="sr-only">Tag, GIVIT gift assistant</DrawerTitle>
          <DrawerDescription className="sr-only">Ask Tag for gift ideas.</DrawerDescription>
          <div className="min-h-0 flex-1 pb-[env(safe-area-inset-bottom)]">
            {open && <Body {...props} />}
          </div>
        </DrawerContent>
      </Drawer>
    );
  }

  if (!open) return null;
  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="false"
      aria-label="Tag, GIVIT gift assistant"
      data-buddy-panel
      tabIndex={-1}
      className="buddy-panel fixed z-[60] flex flex-col overflow-hidden rounded-3xl border border-border bg-background/95 shadow-2xl outline-none backdrop-blur-xl"
      style={{ right: PANEL_MARGIN, bottom: PANEL_MARGIN, width: `min(${PANEL_WIDTH}px, calc(100vw - ${PANEL_MARGIN * 2}px))`, height: panelHeight() }}
    >
      <Body {...props} />
    </div>
  );
}
