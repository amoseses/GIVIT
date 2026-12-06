import { useEffect, useRef } from "react";

/**
 * A fixed, site-wide background layer that drifts as the page scrolls --
 * mounted once at the app shell so every route gets it for free, instead
 * of each page needing its own scroll-linked decoration. Deliberately
 * subtle (low opacity, slow drift): this sits behind real content on
 * pages people actually work in (People, Marketplace, Admin), so it
 * needs to read as ambient atmosphere, never compete with or distract
 * from what's on screen.
 *
 * Reads scrollY directly via rAF rather than useScrollProgress -- that
 * hook measures progress through one specific tall section; this wants
 * the whole document's scroll position, valid on every page regardless
 * of that page's own height.
 */
export function AmbientScrollBackground() {
  const blobARef = useRef<HTMLDivElement>(null);
  const blobBRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    // One frame per scroll burst instead of an endless loop, and the drift
    // is clamped: unbounded, the blobs slid down into the middle of long
    // pages and read as a big hazy shape behind the content.
    function update() {
      raf = 0;
      const y = window.scrollY;
      if (blobARef.current) blobARef.current.style.transform = `translate3d(0, ${Math.min(y * 0.06, 120)}px, 0)`;
      if (blobBRef.current) blobBRef.current.style.transform = `translate3d(0, ${-Math.min(y * 0.04, 120)}px, 0)`;
    }
    function onScroll() {
      if (!raf) raf = requestAnimationFrame(update);
    }
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div
        ref={blobARef}
        className="absolute -left-24 top-[10%] h-[380px] w-[380px] rounded-full bg-givit-ember/[0.04] blur-3xl dark:bg-givit-ember/[0.06]"
      />
      <div
        ref={blobBRef}
        className="absolute -right-24 top-[55%] h-[360px] w-[360px] rounded-full bg-givit-coral/[0.035] blur-3xl dark:bg-givit-coral/[0.05]"
      />
    </div>
  );
}
