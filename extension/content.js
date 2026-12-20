// GIVIT for Chrome: puts Tag, the gift-box buddy from givit.site, on store
// pages. Plain JavaScript, no build step, no network calls of its own: it
// reads the product on the page the shopper is already looking at, and
// every action opens givit.site in a new tab.
//
// Everything Tag draws lives inside a closed shadow root, so the store's CSS
// cannot restyle him and his CSS cannot leak onto the store.
(() => {
  if (window.top !== window || document.getElementById("givit-tag-host")) return;

  const GIVIT = "https://givit.site";
  const SIZE = 64;
  const EDGE = 14;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const store = typeof chrome !== "undefined" && chrome.storage ? chrome.storage.local : null;
  const host_name = location.hostname.replace(/^www\./, "");

  // ---- settings: on/off overall, and per site ------------------------------
  function readSettings() {
    return new Promise((resolve) => {
      if (!store) return resolve({ enabled: true, hiddenSites: [] });
      store.get({ enabled: true, hiddenSites: [] }, resolve);
    });
  }

  // ---- what is on this page ------------------------------------------------
  function text(sel) {
    const el = document.querySelector(sel);
    return el ? el.textContent.replace(/\s+/g, " ").trim() : "";
  }
  function meta(sel) {
    const el = document.querySelector(sel);
    return el ? (el.getAttribute("content") || "").trim() : "";
  }
  function readProduct() {
    let title = "";
    let price = "";
    if (/amazon\./.test(host_name)) {
      title = text("#productTitle");
      price = text("#corePrice_feature_div .a-offscreen") || text("#corePriceDisplay_desktop_feature_div .a-offscreen") || text("#apex_desktop .a-offscreen") || text(".a-price .a-offscreen");
    }
    if (!title) title = meta('meta[property="og:title"]') || text('h1[itemprop="name"]') || text("main h1") || text("h1");
    if (!price) {
      const amount = meta('meta[property="product:price:amount"]') || meta('meta[itemprop="price"]') || (document.querySelector('[itemprop="price"]')?.getAttribute("content") || "");
      price = amount ? (/^\d/.test(amount) ? `$${amount}` : amount) : text('[data-test="product-price"]') || text('[itemprop="price"]');
    }
    // Store names tacked on the end of page titles ("... : Amazon.com").
    title = title.replace(/\s*[:|\-–]\s*(Amazon\.com|Target|Walmart\.com|Etsy|Best Buy).*$/i, "").trim();
    if (title.length > 140) title = `${title.slice(0, 137).trim()}...`;
    const looksLikeProduct = Boolean(title) && (Boolean(price) || /\/dp\/|\/gp\/product\/|\/ip\/|\/listing\/|\/p\/|\/site\/.+\/\d+\.p/.test(location.pathname));
    return looksLikeProduct ? { title, price } : null;
  }

  // ---- Tag's artwork (same drawing as on givit.site) -------------------------
  const TAG_SVG = `
<svg class="tag" viewBox="-8 -14 86 94" width="${SIZE}" height="${Math.round((SIZE * 94) / 86)}" aria-hidden="true" focusable="false">
  <defs>
    <radialGradient id="gt-box" cx="0.34" cy="0.2" r="1"><stop offset="0" stop-color="#ff9a7c"/><stop offset="0.5" stop-color="#ee6247"/><stop offset="1" stop-color="#bd3a26"/></radialGradient>
    <linearGradient id="gt-lid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9e80"/><stop offset="1" stop-color="#e04f35"/></linearGradient>
    <linearGradient id="gt-ribbon" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset="1" stop-color="#f2ac2e"/></linearGradient>
    <radialGradient id="gt-cream" cx="0.4" cy="0.3" r="0.9"><stop offset="0" stop-color="#fffdf9"/><stop offset="0.7" stop-color="#ffeedd"/><stop offset="1" stop-color="#f5cdb0"/></radialGradient>
  </defs>
  <ellipse cx="32" cy="76" rx="24" ry="3" fill="#000" opacity="0.22"/>
  <g class="legL"><rect x="16.5" y="60" width="10" height="11" rx="4.5" fill="#d94a32"/><path d="M14 75 q0 -7.5 7.5 -7.5 q8.5 0 8.5 7.5 z" fill="url(#gt-cream)" stroke="#e8b99a" stroke-width="0.8"/></g>
  <g class="legR"><rect x="37.5" y="60" width="10" height="11" rx="4.5" fill="#d94a32"/><path d="M35 75 q0 -7.5 7.5 -7.5 q8.5 0 8.5 7.5 z" fill="url(#gt-cream)" stroke="#e8b99a" stroke-width="0.8"/></g>
  <g class="arm armL"><path d="M9 41 Q0 45 0 54" stroke="#e25a3f" stroke-width="9" stroke-linecap="round" fill="none"/><circle cx="0" cy="55" r="5.6" fill="url(#gt-cream)" stroke="#e8b99a" stroke-width="0.8"/></g>
  <g class="arm armR"><path d="M55 41 Q64 45 64 54" stroke="#e25a3f" stroke-width="9" stroke-linecap="round" fill="none"/><circle cx="64" cy="55" r="5.6" fill="url(#gt-cream)" stroke="#e8b99a" stroke-width="0.8"/></g>
  <path d="M9 22 H55 Q59 22 59 26 V60 Q59 66 53 66 H11 Q5 66 5 60 V26 Q5 22 9 22 Z" fill="url(#gt-box)"/>
  <rect x="27" y="22" width="10" height="44" fill="url(#gt-ribbon)"/>
  <path d="M5 56 V60 Q5 66 11 66 H53 Q59 66 59 60 V56 Q46 63 32 63 Q18 63 5 56 Z" fill="#000" opacity="0.13"/>
  <rect x="8" y="30" width="3.2" height="22" rx="1.6" fill="#fff" opacity="0.35"/>
  <rect x="11.5" y="28.5" width="41" height="29" rx="13" fill="#000" opacity="0.14"/>
  <rect x="12" y="29.5" width="40" height="28" rx="12.5" fill="url(#gt-cream)"/>
  <g class="eyes">
    <ellipse cx="24" cy="40" rx="3.4" ry="4.3" fill="#2a1712"/><circle cx="22.9" cy="38.2" r="1.35" fill="#fff"/>
    <ellipse cx="40" cy="40" rx="3.4" ry="4.3" fill="#2a1712"/><circle cx="38.9" cy="38.2" r="1.35" fill="#fff"/>
  </g>
  <path class="mouth" d="M27.5 48 q4.5 5 9 0" stroke="#2a1712" stroke-width="2.1" stroke-linecap="round" fill="none"/>
  <ellipse cx="17.5" cy="48.5" rx="4" ry="2.6" fill="#ff7d8e" opacity="0.5"/>
  <ellipse cx="46.5" cy="48.5" rx="4" ry="2.6" fill="#ff7d8e" opacity="0.5"/>
  <g class="lid">
    <rect x="1.5" y="15" width="61" height="13" rx="4" fill="url(#gt-lid)"/>
    <rect x="1.5" y="24.5" width="61" height="3.5" rx="1.7" fill="#000" opacity="0.13"/>
    <rect x="4" y="17" width="20" height="2.6" rx="1.3" fill="#fff" opacity="0.4"/>
    <rect x="27" y="15" width="10" height="13" fill="url(#gt-ribbon)"/>
    <path d="M30 14 C 24 -3, 8 -3, 11 7 C 13 14, 23 16, 30 14 Z" fill="url(#gt-ribbon)"/>
    <path d="M34 14 C 40 -3, 56 -3, 53 7 C 51 14, 41 16, 34 14 Z" fill="url(#gt-ribbon)"/>
    <path d="M26 11 C 22 3, 15 3, 16 7.5 C 17 11, 22 12, 26 11 Z" fill="#d98a17"/>
    <path d="M38 11 C 42 3, 49 3, 48 7.5 C 47 11, 42 12, 38 11 Z" fill="#d98a17"/>
    <rect x="27" y="8" width="10" height="9" rx="4" fill="url(#gt-ribbon)" stroke="#d98a17" stroke-width="0.8"/>
  </g>
</svg>`;

  // The GIVIT mark for the panel header.
  const MARK_SVG = `<svg viewBox="0 0 64 64" width="20" height="20" aria-hidden="true"><defs><linearGradient id="gm" x1="10" y1="12" x2="54" y2="58" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ff5a3d"/><stop offset="1" stop-color="#ff2f87"/></linearGradient><mask id="gmm" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64"><rect width="64" height="64" fill="#fff"/><path d="M -1.03 62.97 L 60.03 21.78 L 62.6 25.6 L 1.54 66.79 Z" fill="#000"/></mask></defs><g fill="url(#gm)"><g mask="url(#gmm)"><path d="M 11 25 H 29.5 V 57 H 16 A 5 5 0 0 1 11 52 Z"/><path d="M 34.5 25 H 53 V 52 A 5 5 0 0 1 48 57 H 34.5 Z"/></g><path fill-rule="evenodd" d="M 30.5 23.5 L 16.5 14.5 L 13.5 4 L 24 7.5 Z M 26.75 18.95 L 19.47 14.27 L 17.91 8.81 L 23.37 10.63 Z"/><path fill-rule="evenodd" d="M 33.5 23.5 L 47.5 14.5 L 50.5 4 L 40 7.5 Z M 37.25 18.95 L 44.53 14.27 L 46.09 8.81 L 40.63 10.63 Z"/></g></svg>`;

  const CSS = `
:host { all: initial; }
* { box-sizing: border-box; font-family: Inter, "Segoe UI", system-ui, -apple-system, sans-serif; }
.root { position: fixed; left: 0; bottom: 10px; z-index: 2147483000; width: ${SIZE}px; will-change: transform; pointer-events: none; }
.body { pointer-events: auto; display: block; width: ${SIZE + 16}px; margin: 0 -8px; padding: 6px 8px 0; background: none; border: 0; cursor: pointer; outline: none; border-radius: 14px; }
.body:focus-visible { box-shadow: 0 0 0 2px #ff5a3d; }
.flip { transition: transform 160ms ease; transform-origin: 50% 50%; }
.facing-left .flip { transform: scaleX(-1); }
.squash { transform-origin: 50% 100%; }
svg.tag { display: block; overflow: visible; filter: drop-shadow(0 6px 10px rgba(0,0,0,0.18)); }
.arm { transform-box: fill-box; }
.armL { transform-origin: 85% 12%; animation: swayL 2.4s ease-in-out infinite; }
.armR { transform-origin: 15% 12%; animation: swayR 2.4s ease-in-out infinite; }
.eyes { transform-box: fill-box; transform-origin: 50% 50%; animation: blink 4.6s infinite; }
.walk .armL { animation: step 360ms ease-in-out infinite reverse; }
.walk .armR { animation: step 360ms ease-in-out infinite; }
.walk .legL, .walk .legR { transform-box: fill-box; transform-origin: 50% 0; }
.walk .legL { animation: leg 360ms ease-in-out infinite; }
.walk .legR { animation: leg 360ms ease-in-out infinite reverse; }
.jump .armL { animation: none; transform: rotate(98deg); }
.jump .armR { animation: none; transform: rotate(-98deg); }
@keyframes swayL { 0%,100% { transform: rotate(0); } 50% { transform: rotate(10deg); } }
@keyframes swayR { 0%,100% { transform: rotate(0); } 50% { transform: rotate(-10deg); } }
@keyframes step { 0%,100% { transform: rotate(18deg); } 50% { transform: rotate(-18deg); } }
@keyframes leg { 0%,100% { transform: rotate(9deg); } 50% { transform: rotate(-9deg); } }
@keyframes blink { 0%,94%,100% { transform: scaleY(1); } 97% { transform: scaleY(0.08); } }

.bubble, .panel {
  position: absolute; bottom: calc(100% + 10px); pointer-events: auto;
  background: #121116; color: #f3f0f5; border: 1px solid rgba(255,255,255,0.1);
  border-radius: 14px; box-shadow: 0 14px 40px rgba(0,0,0,0.35);
  animation: pop 200ms cubic-bezier(0.3, 1.4, 0.5, 1) both;
}
.align-left .bubble, .align-left .panel { left: -6px; transform-origin: 10% 100%; }
.align-right .bubble, .align-right .panel { right: -6px; transform-origin: 90% 100%; }
@keyframes pop { from { opacity: 0; transform: translateY(6px) scale(0.94); } to { opacity: 1; transform: none; } }
.bubble { width: 230px; padding: 11px 32px 11px 13px; font-size: 13px; line-height: 1.4; }
.bubble b { color: #fff; }
.bubble .go { display: inline-block; margin-top: 8px; background: #ff5a3d; color: #fff; border: 0; border-radius: 999px; padding: 5px 12px; font-size: 12px; font-weight: 700; cursor: pointer; }
.x { position: absolute; top: 6px; right: 6px; width: 22px; height: 22px; border-radius: 999px; border: 0; background: none; color: rgba(255,255,255,0.55); font-size: 15px; line-height: 1; cursor: pointer; }
.x:hover { background: rgba(255,255,255,0.08); color: #fff; }

.panel { width: 300px; padding: 14px; }
.head { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
.head .name { font-size: 13px; font-weight: 700; letter-spacing: -0.01em; }
.head .tag-name { font: 700 9px/1 "JetBrains Mono", ui-monospace, monospace; letter-spacing: 0.16em; text-transform: uppercase; color: #ff5a3d; margin-left: auto; margin-right: 22px; }
.product { border-top: 1px solid rgba(255,255,255,0.08); border-bottom: 1px solid rgba(255,255,255,0.08); padding: 10px 0; margin-bottom: 10px; }
.eyebrow { font: 700 9px/1.2 "JetBrains Mono", ui-monospace, monospace; letter-spacing: 0.16em; text-transform: uppercase; color: rgba(255,255,255,0.45); margin-bottom: 5px; }
.ptitle { font-size: 13px; line-height: 1.35; color: #fff; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.pprice { margin-top: 4px; font: 700 13px/1 "JetBrains Mono", ui-monospace, monospace; color: #ff7a5c; }
.actions { display: grid; gap: 6px; }
.btn { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; text-align: left; padding: 9px 12px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.1); background: rgba(255,255,255,0.04); color: #f3f0f5; font-size: 13px; font-weight: 600; cursor: pointer; text-decoration: none; }
.btn:hover { border-color: rgba(255,90,61,0.6); background: rgba(255,90,61,0.08); }
.btn.primary { background: linear-gradient(120deg, #ff5a3d, #ff2f87); border-color: transparent; color: #fff; }
.btn.primary:hover { filter: brightness(1.08); }
.btn .arrow { opacity: 0.7; font-size: 14px; }
.empty { font-size: 13px; color: rgba(255,255,255,0.7); line-height: 1.45; margin: 0 0 10px; }
.foot { display: flex; justify-content: space-between; margin-top: 10px; font-size: 11px; color: rgba(255,255,255,0.45); }
.foot button { background: none; border: 0; padding: 0; color: inherit; font-size: 11px; cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }
.foot button:hover { color: #fff; }
@media (prefers-reduced-motion: reduce) { .arm, .eyes, .walk .legL, .walk .legR, .bubble, .panel { animation: none !important; } }
`;

  // ---- build the DOM ---------------------------------------------------------
  const host = document.createElement("div");
  host.id = "givit-tag-host";
  const shadow = host.attachShadow({ mode: "closed" });
  shadow.innerHTML = `<style>${CSS}</style>
<div class="root align-left" part="root">
  <div class="layer"></div>
  <div class="flip"><div class="squash"><button class="body" type="button" aria-label="Open GIVIT">${TAG_SVG}</button></div></div>
</div>`;
  const root = shadow.querySelector(".root");
  const layer = shadow.querySelector(".layer");
  const body = shadow.querySelector(".body");
  const squash = shadow.querySelector(".squash");
  const svg = shadow.querySelector("svg.tag");

  // ---- position and movement ---------------------------------------------------
  let x = 0;
  let lift = 0;
  let busy = false;
  let panelOpen = false;
  let lastScrollAt = 0;
  let pointer = { x: -9999, y: -9999, at: 0 };
  let dead = false;

  const minX = () => EDGE;
  const maxX = () => Math.max(EDGE, window.innerWidth - SIZE - 90); // clears chat / help buttons in the corner
  const place = () => { root.style.transform = `translate3d(${x}px, ${-lift}px, 0)`; };
  const setFacing = (dir) => {
    root.classList.toggle("facing-left", dir < 0);
    root.classList.toggle("align-right", x > window.innerWidth / 2);
    root.classList.toggle("align-left", x <= window.innerWidth / 2);
  };
  const setMood = (m) => { svg.classList.remove("walk", "jump"); if (m) svg.classList.add(m); };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const rand = (a, b) => a + Math.random() * (b - a);

  // Animate `from -> to` over `ms` with an easing, calling `apply` each frame.
  function tween(from, to, ms, ease, apply) {
    return new Promise((resolve) => {
      const start = performance.now();
      const step = (now) => {
        if (dead) return resolve();
        const t = Math.min(1, (now - start) / ms);
        apply(from + (to - from) * ease(t));
        if (t < 1) requestAnimationFrame(step); else resolve();
      };
      requestAnimationFrame(step);
    });
  }
  const linear = (t) => t;
  const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

  // One hop on a single timeline: stretch at takeoff, arc up (decelerating),
  // fall (accelerating), squash on landing. Height and squash share a clock.
  function hop(height, ms, toX) {
    const fromX = x;
    return tween(0, 1, ms, linear, (t) => {
      if (toX != null) x = fromX + (toX - fromX) * t;
      lift = height * 4 * t * (1 - t);
      const s = t < 0.14 ? 1 + 0.07 * (t / 0.14) : t > 0.9 ? 1 - 0.14 * ((t - 0.9) / 0.1) : 1;
      squash.style.transform = `scaleY(${s})`;
      place();
    }).then(() => {
      lift = 0;
      place();
      return tween(0.86, 1, 200, easeInOut, (s) => { squash.style.transform = `scaleY(${s})`; });
    });
  }

  async function walkTo(target, speed = 70) {
    target = Math.min(maxX(), Math.max(minX(), target));
    const dist = target - x;
    if (Math.abs(dist) < 10) return;
    setFacing(Math.sign(dist));
    setMood("walk");
    const fromX = x;
    const ms = (Math.abs(dist) / speed) * 1000;
    await tween(0, 1, ms, linear, (t) => {
      x = fromX + dist * t;
      lift = reducedMotion ? 0 : Math.abs(Math.sin(t * ms / 360 * Math.PI)) * 4;
      place();
    });
    lift = 0;
    place();
    setMood(null);
    setFacing(Math.sign(dist));
  }

  // ---- staying out of the way --------------------------------------------------
  const CONTROL = 'a[href], button, input, select, textarea, summary, label, [role="button"], [role="link"], [role="tab"]';
  function coversControl(atX) {
    const bottom = window.innerHeight - 10;
    return [[0.2, 0.3], [0.8, 0.3], [0.5, 0.62], [0.5, 0.95]].some(([fx, fy]) => {
      const px = atX + SIZE * fx;
      const py = bottom - SIZE * fy;
      if (px < 0 || py < 0 || px > window.innerWidth || py > window.innerHeight) return false;
      return document.elementsFromPoint(px, py).some((el) => el !== host && Boolean(el.closest(CONTROL)));
    });
  }
  function clearSpot(near) {
    if (!coversControl(near)) return near;
    for (let d = 40; d < window.innerWidth; d += 40) {
      for (const c of [near - d, near + d]) if (c >= minX() && c <= maxX() && !coversControl(c)) return c;
    }
    return null;
  }
  const cursorNear = () => {
    if (Date.now() - pointer.at > 2500) return false;
    const r = root.getBoundingClientRect();
    return Math.hypot(pointer.x - (r.left + r.width / 2), pointer.y - (r.top + r.height / 2)) < 120;
  };

  async function yieldIfCovering() {
    if (busy || panelOpen || reducedMotion || !coversControl(x)) return false;
    busy = true;
    try {
      const spot = clearSpot(x);
      if (spot != null) { await walkTo(spot, 150); return true; }
      if (!cursorNear()) return false;
      const away = pointer.x < x + SIZE / 2 ? 1 : -1;
      await walkTo(x + away * SIZE * 1.8, 260);
      return true;
    } finally { busy = false; }
  }

  // ---- what he does on his own ---------------------------------------------------
  function somewhereElse(near, far) {
    const left = x - minX();
    const right = maxX() - x;
    const dir = Math.random() < right / Math.max(1, left + right) ? 1 : -1;
    return x + dir * rand(near, far);
  }
  async function step() {
    const roll = Math.random();
    if (roll < 0.5) return walkTo(somewhereElse(120, 380), 70);
    if (roll < 0.8) {
      // A short run of hops somewhere new.
      const target = Math.min(maxX(), Math.max(minX(), somewhereElse(100, 260)));
      const hops = Math.max(2, Math.min(4, Math.round(Math.abs(target - x) / 70)));
      const from = x;
      setFacing(Math.sign(target - x));
      setMood("jump");
      for (let i = 1; i <= hops; i++) await hop(22, 380, from + ((target - from) * i) / hops);
      setMood(null);
      return;
    }
    // Look around: a little double bounce in place.
    setMood("jump");
    await hop(14, 300);
    await hop(9, 260);
    setMood(null);
  }

  async function loop() {
    // Arrive: drop in from just above the bottom of the screen.
    x = Math.min(maxX(), Math.max(minX(), window.innerWidth * 0.62));
    lift = 80;
    place();
    setFacing(-1);
    await tween(80, 0, 520, (t) => t * t, (v) => { lift = v; place(); });
    await tween(0.8, 1, 240, easeInOut, (s) => { squash.style.transform = `scaleY(${s})`; });
    showGreeting();
    while (!dead) {
      await sleep(rand(2600, 5200));
      if (dead) break;
      if (document.hidden || panelOpen || reducedMotion) continue;
      if (await yieldIfCovering()) continue;
      if (busy || Date.now() - lastScrollAt < 900 || cursorNear() || bubble) continue;
      busy = true;
      try { await step(); } finally { busy = false; }
      await yieldIfCovering();
    }
  }

  // ---- speech bubble and panel ---------------------------------------------------
  let bubble = null;
  function clearLayer() { layer.innerHTML = ""; bubble = null; }

  function showGreeting() {
    const product = readProduct();
    if (!product || sessionStorage.getItem("givit-tag-greeted") === location.pathname) return;
    sessionStorage.setItem("givit-tag-greeted", location.pathname);
    setTimeout(() => {
      if (panelOpen || dead) return;
      clearLayer();
      bubble = document.createElement("div");
      bubble.className = "bubble";
      bubble.innerHTML = `Shopping for someone? <b>I can check if this is cheaper elsewhere.</b><br><button class="go" type="button">Check</button><button class="x" type="button" aria-label="Dismiss">×</button>`;
      bubble.querySelector(".go").addEventListener("click", (e) => { e.stopPropagation(); openPanel(); });
      bubble.querySelector(".x").addEventListener("click", (e) => { e.stopPropagation(); clearLayer(); });
      layer.appendChild(bubble);
      setTimeout(() => { if (bubble && bubble.isConnected && !panelOpen) clearLayer(); }, 9000);
    }, 900);
  }

  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function open(url) { window.open(url, "_blank", "noopener"); }

  function openPanel() {
    clearLayer();
    panelOpen = true;
    setMood(null);
    root.classList.toggle("align-right", x > window.innerWidth / 2);
    root.classList.toggle("align-left", x <= window.innerWidth / 2);
    const product = readProduct();
    const panel = document.createElement("div");
    panel.className = "panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "GIVIT");
    const q = product ? product.title : "";
    panel.innerHTML = `
      <div class="head">${MARK_SVG}<span class="name">GIVIT</span><span class="tag-name">Tag</span></div>
      <button class="x" type="button" aria-label="Close">×</button>
      ${product ? `
        <div class="product">
          <div class="eyebrow">On this page</div>
          <div class="ptitle">${escapeHtml(product.title)}</div>
          ${product.price ? `<div class="pprice">${escapeHtml(product.price)}</div>` : ""}
        </div>
        <div class="actions">
          <button class="btn primary" data-go="compare" type="button">Find it cheaper on GIVIT <span class="arrow">→</span></button>
          <button class="btn" data-go="ask" type="button">Is this a good gift? Ask Gift AI <span class="arrow">→</span></button>
          <button class="btn" data-go="people" type="button">Who's it for? Open your people <span class="arrow">→</span></button>
        </div>` : `
        <p class="empty">Open a product and I'll check whether it's cheaper elsewhere, or tell me who you're shopping for.</p>
        <div class="actions">
          <button class="btn primary" data-go="gift" type="button">Ask Gift AI for ideas <span class="arrow">→</span></button>
          <button class="btn" data-go="people" type="button">Open your people <span class="arrow">→</span></button>
        </div>`}
      <div class="foot"><span>${escapeHtml(host_name)}</span><button type="button" data-go="hide">Hide on this site</button></div>`;
    panel.addEventListener("click", (e) => {
      e.stopPropagation();
      const go = e.target.closest("[data-go]")?.getAttribute("data-go");
      if (e.target.closest(".x")) return closePanel();
      if (!go) return;
      const priceNote = product && product.price ? ` (${product.price} on ${host_name})` : "";
      if (go === "compare") open(`${GIVIT}/products?q=${encodeURIComponent(q)}`);
      if (go === "ask") open(`${GIVIT}/gift?q=${encodeURIComponent(`Is this a good gift? ${q}${priceNote}`)}`);
      if (go === "gift") open(`${GIVIT}/gift`);
      if (go === "people") open(`${GIVIT}/people`);
      if (go === "hide") {
        readSettings().then((s) => {
          const hiddenSites = Array.from(new Set([...(s.hiddenSites || []), host_name]));
          if (store) store.set({ hiddenSites });
          teardown();
        });
        return;
      }
      closePanel();
    });
    layer.appendChild(panel);
    panel.querySelector(".btn")?.focus();
  }
  function closePanel() { panelOpen = false; clearLayer(); }

  body.addEventListener("click", (e) => { e.stopPropagation(); if (panelOpen) closePanel(); else openPanel(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && panelOpen) closePanel(); });
  document.addEventListener("click", (e) => { if (panelOpen && !e.composedPath().includes(host)) closePanel(); });
  window.addEventListener("pointermove", (e) => { pointer = { x: e.clientX, y: e.clientY, at: Date.now() }; }, { passive: true });

  // While the page scrolls he strolls along the floor with it; nothing more.
  let scrollIdle = 0;
  let lastY = window.scrollY;
  window.addEventListener("scroll", () => {
    const dy = Math.max(-120, Math.min(120, window.scrollY - lastY));
    lastY = window.scrollY;
    lastScrollAt = Date.now();
    if (busy || panelOpen || reducedMotion || !dy) return;
    const dir = root.classList.contains("facing-left") ? -1 : 1;
    let next = x + dir * Math.abs(dy) * 0.22;
    if (next <= minX() || next >= maxX()) { next = Math.min(maxX(), Math.max(minX(), next)); setFacing(-dir); }
    x = next;
    place();
    setMood("walk");
    clearTimeout(scrollIdle);
    scrollIdle = setTimeout(() => { if (!busy) setMood(null); }, 160);
  }, { passive: true });
  window.addEventListener("resize", () => { x = Math.min(maxX(), Math.max(minX(), x)); place(); });

  function teardown() { dead = true; host.remove(); }

  // Turned off from the toolbar popup: go away at once, come back when on.
  if (store && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes) => {
      if (changes.enabled && changes.enabled.newValue === false) teardown();
    });
  }

  readSettings().then((s) => {
    if (!s.enabled || (s.hiddenSites || []).includes(host_name)) return;
    (document.body || document.documentElement).appendChild(host);
    place();
    loop();
  });
})();
