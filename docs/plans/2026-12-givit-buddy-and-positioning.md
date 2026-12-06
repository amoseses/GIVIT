# GIVIT: end-to-end change plan (December 2026)

> **Status: FINAL, ready to build** (Dec 6, 2026). All open decisions are made: the buddy is named **Tag**; membership goes back on with the existing Gold price; the cut list is approved (Phase 9). Phase 10 (catalog scale) is Atticus's and is out of scope for this build.
>
> **Kickoff prompt for Sonnet:**
> *"Read docs/plans/2026-12-givit-buddy-and-positioning.md fully. Build it phase by phase in the order given in 'Suggested order and owners', skipping Phase 10. After each phase: type-check, build, verify in the givit-dev preview (light and dark, desktop and mobile, reduced motion), commit with a plain message, then git fetch, pull --rebase and push. Follow every rule in section 0. Don't ask me questions unless something in the plan is impossible; if it is, pick the closest option that fits the plan and note it in the commit."*

Planned with Opus, to be executed with Sonnet, one phase at a time. Each phase gets its own commit (or a few), and is verified before the next phase starts.
**Abhi's items are marked ★ and are planned in the most detail.**

---

## 0. Read this first (rules for whoever executes)

**Repo and paths**
- Repo: `C:\Users\kaaka\Desktop\GIVIT\tlss`. Frontend: `artifacts/givit-platform/src` (written as `src/` below).
- Serverless: `api/*.ts`. Shared server code: `server/api-lib/*.mjs`.

**Hard limits**
- Vercel Hobby allows exactly **12 functions and 2 crons**. Never add a new file under `api/`.
- New server work becomes a `?action=` branch on an existing function. `api/metadata.ts` is the usual home.

**Teammates**
- Atticus pushes to `main` constantly.
- Before every push: run `git fetch`, check `git log HEAD..origin/main`, then `git pull --rebase`. Resolve conflicts by keeping both sides' intent.
- Never hard reset.

**Secrets**
- Never touch `.env` values. Only add placeholder names to `.env.example`.
- Check `.env.example` for real secrets before committing; it has leaked twice.

**Honesty**
- Savings claims must be real. Never invent prices, discounts, "X% cheaper" or ratings.

**Line endings**
- Files are mixed CRLF and LF. Preserve whatever each file already uses.

**Verification, every phase**
- Type-check: `corepack npx tsc --noEmit` (in `artifacts/givit-platform`).
- Type-check the API: `corepack npx tsc -p api/tsconfig.json --noEmit` (repo root).
- Build: `corepack pnpm run build`.
- Preview: `preview_start` with name `givit-dev`. Check the console for errors and take a screenshot.
- Test with `prefers-reduced-motion` and in both light and dark mode.

**Commits**
- Plain messages, no attribution lines.

**Animation**
- `framer-motion` is already installed. Use it; don't add GSAP or Lottie.
- Respect `prefers-reduced-motion` everywhere.

---

## 1. The positioning (what every change serves)

GIVIT is **the gift specialist**. We are not trying to out-Amazon Amazon. No single feature is the pitch; the four together are:

1. **Gifts only.** Every product, filter and word is about giving.
2. **Always in season.** The site re-themes and re-ranks itself for the next occasion: Christmas, then New Year's, then Valentine's, and so on.
3. **The best gift for your max price, not the cheapest one.** We scan Amazon, Etsy, eBay and DataForSEO / Google Shopping (more coming) and rank by quality for the budget.
4. **It remembers your people.** Interests, dates, sizes and past gifts live in one place, and the AI uses them.

**Audience:** teens and families. **The one-line test for any screen:** would this make a better gift list than an Amazon wishlist? If a section doesn't serve one of the four points, it's a candidate to cut (see Phase 9).

**Hero copy direction** (the home page already says "Give like you really know them"): keep it. Add a short row of four proof chips under it:
- "Gifts only"
- "Updated for Christmas" (this is seasonal)
- "Best pick for your budget across 4+ stores"
- "Remembers your people"

---

## Phase 1: Quick wins (about half a day)

### 1a. NVIDIA Inception backer
- `src/components/marketing/sponsor-marquee.tsx`: add a third item next to Microsoft for Startups (line ~10) and AWS Activate (line ~22).
  - Use the same markup.
  - Label: **"NVIDIA Inception"**.
  - Use a simple inline SVG mark or a text logo in NVIDIA green `#76B900`. Don't hotlink their logo.
  - Check that the marquee's duplicate track (if it loops) includes the new item too.
- `src/pages/about.tsx:~72` ("Backed by") and `src/components/layout/site-footer.tsx:~89`: add NVIDIA Inception wherever the other two are listed.

### 1b. The "icicle-like" background thing, and real icicles
**Diagnose first; don't guess.**
1. Open the preview, take a full-page screenshot on `/`, `/home`, `/products` and `/people`, in light and dark mode.
2. Toggle each background layer off one at a time in DevTools until the odd element disappears. The layers mounted in `App.tsx` (lines ~124–125) are:
   - `AmbientScrollBackground`: two 520–560px blurred blobs, `fixed -z-10`.
   - `SeasonalSnow`: canvas, `fixed -z-[5]`.
   - In the header: `HolidayGarland` (34px SVG plus two light strips, `site-header.tsx:~110`).
   - On some pages: `GiftCosmos` and `AmbientParticles` canvases.
3. Fix whichever it is. **The most likely culprit** is the `AmbientScrollBackground` blobs. They translate with scroll forever (`y * 0.06`), so on long pages the top blob drifts down into view as a big hazy shape.
   - Fix: clamp the translate, for example `Math.min(y * 0.06, 160)`.
   - Reduce the size to about 380px and the opacity to about half.
   - Or delete the component entirely if the page looks fine without it.
4. Also stop its rAF loop from running when the page isn't scrolling. Today it runs every frame forever. Use a `scroll` listener plus a single rAF.

**Then add tasteful icicles at the bottom** to mirror the garland at the top:
- New `src/components/ui/holiday-icicles.tsx`: a single SVG strip, 100% wide and about 28px tall, with irregular downward-pointing icicles.
  - Ice gradient: white to `#cfe8ff` at 70% opacity.
  - A soft drip highlight.
  - One or two icicles get a slow, randomized "glint" shine (a CSS `@keyframes` on a gradient mask).
- Mount it at the top edge of the **footer**, hanging down into the footer. Don't fix it to the viewport, because that would cover content.
- Show it only when `isHolidaySeason()` (`src/lib/season.ts`) is true. In Phase 2 this becomes "only when the active season is winter".
- `aria-hidden`, `pointer-events-none`. Hide the glint under reduced motion.

---

## Phase 2: Seasonal engine (about 1 day)

Today `src/lib/season.ts` only has `isHolidaySeason()`, a yes/no Christmas check that `App.tsx` and `site-header.tsx` call. Replace it with a season config so the site re-themes itself.

**New `src/lib/season.ts` API**
- `getActiveSeason(now = new Date()): Season` and a `useSeason()` hook.
- Keep `isHolidaySeason()` as a thin wrapper for now, so nothing breaks.
- Allow a `?season=valentines` query override so the team can preview upcoming seasons.

**Season shape**
```ts
type Season = {
  id: "christmas" | "new-year" | "valentines" | "mothers-day" | "graduation" | "fathers-day" | "back-to-school" | "halloween" | "default";
  start: string; end: string;           // "MM-DD"; Mother's/Father's Day computed (2nd Sun May / 3rd Sun Jun)
  label: string;                        // "Christmas"
  headlineChip: string;                 // "Updated for Christmas"
  countdownTo?: string;                 // "12-25" → "18 days to Christmas"
  decorations: { snow?: boolean; garland?: boolean; icicles?: boolean; hearts?: boolean; confetti?: boolean };
  accent?: string;                      // optional tint, keep subtle
  boostCategories: string[];            // marketplace ranking boost
  buddyOutfit: "santa-hat" | "party-hat" | "heart" | "none";   // Phase 7
  buddyLines: string[];                 // seasonal speech bubbles
};
```

**Dates**

| Season | Dates |
|---|---|
| Christmas | Nov 15 – Dec 26 |
| New Year's | Dec 27 – Jan 2 (confetti, party hat) |
| Valentine's | Jan 15 – Feb 14 (floating hearts replace snow, pink accent) |
| Mother's Day, Graduation, Father's Day, Back-to-school, Halloween | Set similarly |
| Default | Everything else |

**Wire it in**
- `App.tsx`: render snow, hearts or confetti from `season.decorations`.
- `site-header.tsx`: garland only for Christmas.
- Footer: icicles for Christmas and New Year's.
- Home: hero chip shows `headlineChip` plus a countdown.
- Products: a default sort boost for `boostCategories`, and a seasonal rail at the top ("Valentine's picks").
- Gift AI: seasonal starter prompts.

**New decoration components:** `floating-hearts.tsx` and `confetti-burst.tsx`.
- Use the same canvas pattern as `seasonal-snow.tsx`.
- Set `-z-[5]`, keep opacity low, and pause when the tab is hidden.

**SEO:** set the `<title>` and meta description per season. For example: "Valentine's gifts they'll actually love | GIVIT".

---

## Phase 3: ★ Gift AI auto-saves and updates people (Abhi / Atti)

**Goal:** as you chat about someone, GIVIT notices who they are and what they like, and offers to save or update them **inline, with one tap**. No trip to the People page.

### What exists today (in `src/components/gift/gift-finder-chat.tsx`)
- `findSavedRecipient()`, `findRecipientByNameOrRelationship()`.
- A `confirmRecipient` message type (line ~30), shown with buttons at line ~887.
- `elaborateRecipient()`.
- `saveGiftRecipient()`, which saves notes at line ~770.
- The **brief form** fields `recipient`, `relationship`, `age`, `budget`, `interests`, `avoid` (lines ~822–845). These are already structured person data.
- The `GiftRecipient` columns (`src/types/database.ts:204`) are `name`, `relationship`, `default_budget_cents`, `interests[]`, `avoid_terms[]`, `notes`, plus email, phone and shipping.
- `saveGiftRecipient` already fires `RECIPIENTS_CHANGED_EVENT`, so the profile ring and People page refresh by themselves.

### Detection: two sources, merged
1. **The brief form** (deterministic and free). Any time the brief has a name or relationship, that's a person candidate. Map:
   - `interests` → `interests[]`
   - `avoid` → `avoid_terms[]`
   - `budget` → `default_budget_cents`
   - `age` → a note line
2. **The AI reply** (for free-text chat). Find the Gift AI server call; the chat hits `/api/metadata?...` around line 243, so follow it into `api/metadata.ts` and `server/api-lib`.
   - Extend the AI's system prompt and response schema with an optional `person` object:
     `{ name?, relationship?, ageRange?, interests?: string[], avoid?: string[], budgetMax?: number, occasion?: string, date?: "MM-DD" }`
   - Instruct it: "fill only what the user actually said; never guess".
   - This adds no extra API call.
   - If the server path is Atticus's anonymous-safe flow, coordinate with him. The `person` field must work for guests too.
   - **Fallback if the AI is unavailable:** a small client regex for "my mom / my sister Emma / for Jake who likes X" covers the common cases.

### Matching and merging (new `src/lib/people/person-merge.ts`, pure functions plus unit-testable)
- `matchPerson(candidate, saved[])`:
  - Match by exact case-insensitive name first, then by relationship when the name is missing and exactly one saved person has that relationship ("mom").
  - Never match on a fuzzy name alone.
- `diffPerson(saved, candidate)` returns **only what's new**:
  - Interests and avoid terms not already present (case-insensitive, trimmed, singular/plural tolerant).
  - Relationship or budget only if the saved field is empty.
- `applyDiff(saved, diff)`:
  - Union the arrays and keep the order.
  - Append notes as `"Dec 6: mentioned she's into pottery"` and never overwrite existing notes.
  - Never overwrite non-empty fields without an explicit edit.

### The inline UI (new message type `personSuggestion` in the chat)
**New person:** a compact card under the AI reply.
> 👤 **Save Emma to your people?** · sister · pottery, running · avoid: candles · under $60
> [**Save**] [Edit] [Not now]

- **Save** writes the record in one tap. The card morphs into "✓ Emma saved · View".
- **Edit** expands the chips inline. Each chip can be removed, and name and relationship are editable. Never navigate away.

**Existing person:** a quieter one-line strip.
> ✨ Update **Mom**: + pottery, + avoid candles  [**Update**] [×]

**Auto-update setting:** "Keep my people updated automatically" in Account → Preferences, **on by default**.
- When it's on, updates to *already-saved* people apply silently, with a toast "Updated Mom · Undo" (Undo calls `saveGiftRecipient` with the previous values).
- New people always need the one Save tap. We never create records on our own.
- Store the setting on `profiles` if a column is cheap. Otherwise use `localStorage` (`givit:auto-update-people`).

**Throttle:** at most one suggestion card per person per conversation. If the user taps Not now, don't ask about that person again this session.

**Guests:**
- Keep the candidate in `localStorage` (`givit:pending-people`). Show "Save Emma (sign up free)".
- After signup or login, `auth-callback` flushes pending people into `gift_recipients` and shows "We saved Emma from your chat".

**Hook into the buddy (Phase 7):** when a person is saved, the buddy does a little celebrate hop.

**Search uses the person immediately:** after saving, the next search includes their interests and avoids, just as the existing `confirmRecipientAndSearch` does.

**Done when**
- Chatting "gift for my sister Emma, she loves pottery, under $60" shows the card.
- One tap creates Emma with those fields.
- The header profile ring updates.
- Mentioning "Emma also runs" later shows the Update strip (or auto-applies with Undo).
- Guests are prompted to sign up, and the person survives signup.

---

## Phase 4: ★ Search by people in Gift AI (Abhi)

**What's most enticing:** when someone opens Gift AI, the first thing they see is their own people as tappable cards, each **already showing a top pick**. It feels like GIVIT has been thinking about them. One tap gets the full results.

### Empty state of the chat (replaces or sits above the starter prompts)
A horizontal, scrollable **"Who are we shopping for?"** row.

**Your people** (saved). Each card shows:
- Avatar (initials or photo), name, relationship.
- The next occasion with a countdown ("Birthday · 12 days"), using `nextOccurrenceDate` as on home.
- A small thumbnail of the **top pick** for them.
  - Compute it client-side from the current catalog using their interests, avoids and budget, with the same scoring the chat uses.
  - It's cheap, and there's no AI call until they tap.
- Sort order: soonest occasion first, then most recently updated.

**Suggested** (people they haven't added).
- Logged in: relationships missing from their list (Mom, Dad, Partner, Best friend, Sibling, Teacher, Coworker), plus their Secret Santa match if they're in a group.
- Guests: the same templates.
- Tapping a suggestion starts the chat pre-filled ("Gift for my mom") and naturally triggers the Phase 3 save card.

### In the input
- Typing `@` or a saved name opens an autocomplete of people (keyboard navigable).
- Choosing one inserts a **person pill** in the input: `[👤 Mom ×] something cozy under $50`.
- The pill means "use Mom's saved profile for this search": interests, avoids and budget as defaults. It reuses `confirmRecipientAndSearch` so the existing confirm flow is satisfied.
- A search icon at the left of the input opens a people search box. It filters as you type, across both saved and suggested people.

### Results header
When a person is active, show "For **Mom** · pottery, gardening · under $50 · [change]" above the results, so it's clear the picks are personalized.

**Done when**
- A logged-in user with three saved people sees three cards with pick thumbnails.
- `@mo` → Mom.
- Results say "For Mom".
- Guests see Suggested cards.
- Everything works on mobile (the row scrolls horizontally).

---

## Phase 5: ★ AutoGift: keep it, hide it for now, reframe it (Abhi)

The decision: AutoGift **stays in the code** but is **edited out of the site for now**. When it returns, it **never buys or ships**. It picks, reminds, and sends you to the retailer.

1. **Feature flag.** Add `AUTOGIFT_VISIBLE = import.meta.env.VITE_ENABLE_AUTOGIFT === "true"` (default off) in a small `src/lib/flags.ts`. Add `VITE_ENABLE_AUTOGIFT=` as a placeholder in `.env.example`.
2. **Hide entry points when the flag is off.**
   - `header-profile-button.tsx:263` (the "AutoGift" menu item).
   - `site-nav-menu.tsx`.
   - Home and landing sections or CTAs mentioning AutoGift. Grep `AutoGift|autogift|concierge` across `src/pages` and `src/components`.
   - Onboarding wizard entry points.
   - The SMS consent text in `notification-settings.tsx` mentions "AutoGift approval requests". Change it to "gift reminders" for new consents only; the old text stays frozen per user, which is by design.
   - **Keep the routes** (`/concierge`, `/autogift/recommend`) reachable by direct URL for the team.
3. **Reframe the copy and flow** (so it's ready when the flag flips).
   - `pages/concierge.tsx:31–32` currently says "your saved card charged and the order fulfilled and shipped". Replace it with: "When a date gets close, AutoGift picks the best gift for your budget and texts you. One tap takes you to the store to buy it. We never charge you or ship anything."
   - Approval now means "open retailer link", not "charge card". Find the approve and purchase handlers and route them to the product's retailer URL. Track the click with the existing `api/track`.
   - Hide the shipping-address fields in the AutoGift setup. Don't drop the DB columns.
   - **Leave the crons alone.** `dispatch-notifications` already sends reminders; just make sure it doesn't call any purchase path. Grep for `autogift_purchase` and Stripe charges in the AutoGift code. Disable them behind the flag; don't delete them.

---

## Phase 6: Membership, made real and prominent (half Abhi, coordinate with Atticus)

**Decided (Dec 6):** turn membership back on now with what already exists in Stripe. Set `MEMBERSHIP_ENABLED = true` in `src/lib/credits/credits.ts:43` (Atticus hard-coded it off for the free beta). Leave `spendCredit` as the free no-op, so Gift AI stays free for everyone. No new Stripe price and no new Vercel variables.

### Tiers: two cards, real perks only
| Card | Price | What you get |
|---|---|---|
| **Free** | $0 | Gift AI, My People, reminders, seasonal picks, Tag the buddy; savings tags visible but the cheaper pick blurred |
| **Gold** (the existing `member` tier) | $6.99/mo | Every cheaper pick unblurred, 40 monthly credits, cancel any time |

- Only list perks that exist on launch day (`MEMBERSHIP_PERKS`).
- A Platinum tier can be added later, once a Stripe price exists. Don't show a fake third card.

### The gift-box reveal into glass cards (new `src/components/membership/gift-box-tiers.tsx`)
Both ideas combined: a gift box opens, and a **frosted-glass card** rises out of it. The glass card is `backdrop-blur-xl`, `bg-white/10`, a 1px white/20 border and a soft ember glow at the edge; there's a light-mode equivalent.
- Reuse `src/components/ui/gift-box-3d.tsx` if it fits.
- Two closed boxes (plain kraft wrap for Free, gold wrap for Gold), gently bobbing.
- On click, or automatically when scrolled into view on desktop, the selected box:
  1. Wiggles.
  2. Pops its lid up and off.
  3. Releases a small burst of ribbon confetti.
  4. Slides its **tier card** up out of the box (framer-motion spring).
- Each card shows the price, perks and CTA.
- Gold is pre-highlighted with "Most popular". The glass card tilts slightly toward the cursor (3D, under 6°).
- The cards are real buttons, and keyboard and screen-reader friendly: the animation is decoration, and the content is always in the DOM.
- Reduced motion: show the cards already open.

### Prominence
- New `/membership` page, linked from the header with a small gold "Get Gold" pill.
- On home: one section after the hero proof chips.
- In the profile dropdown.
- Every blurred "Unlock with membership" card links there with `?from=savings`.
- **Remove "beta" wording** sitewide:
  - The `App.tsx` beta banner (has `data-keep-caps`).
  - The `/beta` route can stay as an alias but shouldn't be linked.
  - `beta-tester-survey` gets unlinked (Phase 9).
  - Grep `beta|Beta|BETA` in user-facing text.
- **Activation on return:** `account.tsx` should call `syncMembership()` when it sees the Checkout return param, then show a celebratory "Welcome to Gold" with the box animation. This is in the summary as not yet built, so verify it.

### Sitewide motion polish (small, consistent)
- Page transitions: a 150ms fade and 4px rise on route change, via framer-motion `AnimatePresence` in `App.tsx`.
- Buttons: a subtle press scale (`active:scale-[0.98]`) on primary CTAs.
- Product cards: lift and shadow on hover; image zoom 1.03.
- Count-up on savings numbers (the `count-up.tsx` component already exists).
- Keep the existing `Reveal` component (`src/components/ui/reveal.tsx`) for section entrances. Don't add another system.

---

## Phase 7: ★★ The Buddy (Abhi; the signature feature)

**The idea:** a small, original gift-box character that lives on every page. It walks along the bottom of the screen, does the occasional somersault or edge-to-edge hop, offers context-aware suggestions in speech bubbles, and **opens Gift AI when clicked**. It is the bridge that merges Gift AI and the Marketplace.
- Inspirations for tone: friendly assistant mascots and playful "bean" characters.
- **The design must be our own.** Don't copy any existing character.

### 7a. Character design
- **Name: Tag** (decided). A gift tag says who a gift is for, and a price tag is what he hunts for. Design him as a **little gift tag with a face**, tied by its string to a small gift box he carries or drags. The tag's punched hole is his "cowlick", and the string bounces as he walks. This matches the savings tags already on the site.
- **Body:** a rounded gift-tag shape (a rectangle with a clipped, pointed top and a punched hole) in GIVIT ember (`#e5593f`), with a coral string tied to a tiny gift box he carries.
- **The bow on top doubles as "ears":** it perks up when listening and droops when sleeping.
- **Face:** two big oval eyes with highlights (blink every 3–6 seconds at random), a tiny mouth that changes shape per state.
- **Limbs:** stubby legs (two short rounded rects), no arms. The bow loops act as hands when it waves.
- **Lid:** a separate layer, so it can pop open (used for "thinking" and "found it!" with a sparkle coming out).
- **Seasonal outfits** from Phase 2's `buddyOutfit`: Santa hat, party hat, heart sticker.
- **Build it as one inline SVG with named groups** (`#body #lid #bow #eyeL #eyeR #mouth #legL #legR #outfit`), animated with framer-motion. No image assets and no Lottie, so it stays crisp, themeable (dark mode) and tiny.
- Size: about 56px on desktop, 44px on mobile.

### 7b. Behavior (a state machine, `src/components/buddy/use-buddy-brain.ts`)

| State | Behavior |
|---|---|
| `idle` | Breathing (scaleY 1 → 1.03), blinking, occasional look toward the cursor |
| `walk` | Walks to a random x along the bottom lane, waddling the legs and bobbing the body |
| `hop` | Small jump |
| `somersault` | Full 360° flip with squash and stretch on landing (rare, at most once every 2 minutes) |
| `edge-dash` | Runs or hops from one screen edge to the other (rare) |
| `peek` | Hides off-edge with only the eyes and bow showing |
| `talk` | Speech bubble shown, bow perked |
| `think` | Lid lifts slightly and dots appear in the bubble, while Gift AI is loading |
| `celebrate` | Jumps and pops its lid with a sparkle when a person is saved, an item is wishlisted, or a membership is activated |
| `sleep` | After 60 seconds of inactivity: eyes closed, "z" floats, bow droops; wakes on mouse move |
| `docked` | Sits still in the bottom-right corner. Used by quiet mode, mobile, and reduced motion |

### Rules so it's charming, not annoying (these are requirements)
- It moves only in a **bottom lane about 90px tall**, and never over the header.
- It goes `docked` whenever:
  - Any input or textarea is focused.
  - A modal, dialog or drawer is open.
  - The user is scrolling quickly.
  - The cursor is within 120px of it (so it doesn't run away from someone trying to click it; it looks at the cursor instead).
- A big move (walk, somersault, dash) happens at most every 20–45 seconds, at random. It's idle most of the time.
- Speech bubbles:
  - At most one every 90 seconds, and at most three per page view.
  - Auto-hide after 7 seconds.
  - × dismisses; dismissing three times in a session switches it to quiet mode for that session.
- **Quiet mode toggle:** right-click or long-press the buddy shows "Quiet mode", "Hide for today" and "Hide buddy".
  - Stored in `localStorage` (`givit:buddy`).
  - It can also be turned back on in Account → Preferences.
- **Hidden on** `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/auth-callback` and `/admin`. Hidden while printing.
- **Mobile:** always `docked` (44px, bottom-right, above any bottom bars), with an occasional idle hop in place. No walking.
- `prefers-reduced-motion`: `docked`, no flips, bubbles still allowed.
- **Never overlaps the footer's links.** When the footer is in view, the lane rises above it or the buddy docks.

### Performance
- Lazy-load the whole buddy with `React.lazy`, after `requestIdleCallback`, so it never slows the first paint.
- Animations are transform and opacity only, GPU friendly.
- No per-frame JS while idle: framer-motion keyframes, not a rAF loop.
- Pause everything when `document.hidden`.
- Budget: under 25KB gzipped for the buddy chunk.

### 7c. What the speech bubbles say (`src/components/buddy/buddy-lines.ts`)
**A local rules engine, not the AI**, so there's no cost or latency. The first matching rule wins:

| Where / when | Bubble |
|---|---|
| A saved person's date is within 21 days (from `useRecipients` plus `nextOccurrenceDate`) | "Mom's birthday is in 12 days. Want 3 picks?" → opens Gift AI with the Mom pill |
| `/products`, browsing for 20 seconds or more | "Tell me a budget and I'll find the best one in here." |
| `/products/:slug`, viewed for 15 seconds or more | "Want me to check if this is cheaper somewhere else?" → opens AI with "find this cheaper" |
| `/people`, a person has no interests saved | "Tell me what Jake's into and I'll remember it." |
| `/wishlist` | "I can watch these for price drops." (Gold perk; a soft upsell) |
| Seasonal | From `season.buddyLines`: "18 days to Christmas! Who's left on your list?" |
| First visit, guest | "Hi! I'm Tag. Tell me who you're shopping for 🎁" |
| Profile incomplete | "Add your first person and I'll start remembering for you." |

### 7d. Click → Gift AI: the merge of AI and Marketplace
- **Clicking the buddy** opens the **Buddy Panel**, a docked chat panel anchored above the buddy.
  - Desktop: about 400×600, bottom-right.
  - Mobile: a bottom sheet using the existing `drawer.tsx`.
  - The buddy hops up and "sits" on the panel's top edge while it's open. It's a cute touch.
- The panel **reuses `GiftFinderChat`**; don't fork it.
  - Refactor it to accept a `variant: "page" | "panel"` prop. The panel hides the big brief form behind an "Add details" toggle (Atticus already collapses it on mobile, so reuse that).
  - Same people row (Phase 4) and same save cards (Phase 3).
- **Results inside the panel are marketplace cards** (the same `GiftCard`, with savings tags and member lock). Each one has:
  - "View": the product page.
  - "Buy at {Retailer}": an outbound link, tracked.
  - **"More like this in Marketplace"**: deep-links `/products?q=…&budget=…&for=<personId>`, so the Marketplace opens pre-filtered with a "Picked with Tag for Mom" banner.
- **The marketplace talks back to the buddy:**
  - On `/products`, every product card gets a tiny buddy-face button, "Ask Tag". It opens the panel with that product as context: "Find something like this but better under $X", "Is this a good gift for Mom?", "Find it cheaper".
  - **Drag a product card onto the buddy** to ask about it. This is the unique interaction: desktop only, with HTML5 drag events. The buddy opens its lid to "catch" it.
- **The full-page `/gift` stays** for long sessions. The panel has an "Expand" button that goes to `/gift` with the conversation carried over: keep the messages in a small shared store or `sessionStorage`.
- Global shortcut: **Ctrl/⌘ + K** or `/` opens the Buddy Panel.

### 7e. Files

```
src/components/buddy/
  buddy.tsx            // mounts in App.tsx; lazy; reads route + season + prefs
  buddy-character.tsx  // the SVG + framer-motion variants per state
  use-buddy-brain.ts   // state machine + movement scheduling + docking rules
  buddy-bubble.tsx     // speech bubble (aria-live="polite")
  buddy-lines.ts       // rules engine for bubble text
  buddy-panel.tsx      // wraps GiftFinderChat variant="panel"
  buddy-events.ts      // window events: "givit:buddy-celebrate", "givit:buddy-open" {prefill, product, personId}
```

- Other features fire `buddy-events` (person saved → celebrate; "Ask Tag" → open), so nothing imports the buddy directly.
- Accessibility: the buddy is a `<button aria-label="Open GIVIT gift assistant">`, focusable and Enter-to-open. The panel traps focus and Esc closes it.

### 7f. Build order inside Phase 7
Each step is shippable on its own.
1. Character SVG plus idle and blink, docked bottom-right; click opens the panel. *(Already useful.)*
2. Panel reusing `GiftFinderChat`, with the "More like this in Marketplace" deep-link.
3. Walk, hop and the docking rules.
4. Bubbles plus the rules engine.
5. Somersault, edge-dash, peek, sleep, celebrate, outfits.
6. "Ask Tag" on product cards, then drag-to-buddy.

---

## Phase 8: Relationship brain upgrade, as a scroll-zoom section (1–2 days)

**Decided (Dec 6):** the brain becomes one sleek, expansive, full-width section on home. It **replaces `RecentMemoryFeed` and `RelationshipInsights`**, so their content moves *inside* the brain. As you scroll, the camera **keeps zooming in**:
1. **The whole brain:** every person as a glowing node, with pulses travelling along the connections.
2. **Zoom into a region:** the person with the soonest occasion, or the one you click. Their node grows and the others blur away.
3. **Zoom into the person:** their memories float around them (interests, avoids, past gifts, dates). This is where the old "recent memory" items appear.
4. **Zoom into one insight:** for example "Mom's birthday in 12 days · she's into pottery", with a CTA ("3 picks for Mom" opens Tag's panel).

Implementation:
- Use a sticky container (about 250vh tall) with framer-motion `useScroll`/`useTransform` driving `scale` and `translate` on the SVG group.
- It must feel smooth, not hijacked: **native scrolling only, no scroll-jacking or wheel capture.** On mobile, use a shorter version (about 150vh) or the static stepped version.
- Reduced motion: four static stacked panels.
- Every step must show real data (the user's people). For guests, use a clearly labelled sample ("Example: how GIVIT remembers").

The visual details below still apply:

`src/components/personalization/relationship-graph.tsx` (667 lines) is the memory graph. Make it read as a **brain**:
- **Layout:** arrange the nodes inside a soft brain silhouette (two hemispheres): a faint SVG outline path with a slight gyri texture at 6–8% opacity behind the graph. The user sits at the center.
- **Edges become axons:** curved paths with a thin base stroke.
- **Pulses:** small glowing dots travel along the edges using an SVG `<circle>` with `<animateMotion>` on the path, or a dashoffset animation.
  - Stagger them randomly every 2–5 seconds per edge.
  - Edges to people with a **soon occasion** pulse more often and in ember. Others are dimmer.
- **Electrodes:** each person node gets a small ring with 3–4 tiny "electrode" dots, which light up in sequence when hovered or when that person's memory is updated (listen for `RECIPIENTS_CHANGED_EVENT`). A ripple "fires" when a new memory arrives.
- **New memory = firing:** when Phase 3 saves or updates someone, their node flashes and a pulse races from the center to them.
- Performance: cap pulses at about 12 at a time. Pause when offscreen (IntersectionObserver) or when the tab is hidden. Reduced motion means static glow and no pulses.

---

## Phase 9: Strip extra stuff (without breaking anything)

The approach: **unlink first, delete later.** Remove entries from nav, menus and home. Keep the routes and code for a release, then delete whatever nobody missed.

**Approved cut list (Dec 6):**
- **Orders:** remove from the profile menu (`header-profile-button.tsx:250`), the footer (`site-footer.tsx:55`) and the account page (`account.tsx:~705`). Replace with Wishlist and Membership.
- **Beta stuff:**
  - Remove the beta banner in `App.tsx`.
  - Remove "Beta tester survey" from the menu (`site-nav-menu.tsx:47`) and the footer (`site-footer.tsx:71`).
  - Unlink the `/beta` alias.
  - Remove "beta" from user-facing copy.
  - **Keep the Feedback link.**
- **Insights and Recent memory sections:** fold them into the brain (Phase 8).
- **Home page sections:** drop the tall `HowItWorksScroll` for logged-in users (keep it for guests or on landing).
  - The home order becomes: Hero → profile completion → People dashboard → **Brain zoom** → Trending rail → Membership → footer line.
- **Landing side dot-nav:** remove `ScrollProgressRail` from `landing.tsx:198`.
- **Landing scrolling that feels odd:** the user reports the main page can be moved around and doesn't scroll normally.
  1. Check for horizontal overflow: add `overflow-x: clip` on `html, body`, and find the element wider than the viewport. Likely candidates are the GiftCosmos canvas, the marquee, or negative-offset blobs.
  2. Check for anything that captures wheel or touch events.
  3. Shorten the pinned `StoryScroll` (currently `STORY_STEPS.length * 90vh`) so it doesn't feel stuck.
  4. Test with a trackpad and on mobile: the page must not pan sideways or rubber-band.
- **Keep "Submit a product"** so users can still submit. Move it from the account quick links to the footer and the Marketplace empty state.

## Phase 10: Catalog scale toward 1M items, fast and SEO-friendly (Atticus-heavy; plan only)

**Why it's 589 today:** `fetchAllProducts()` (`src/lib/data/data-layer.ts:95`) merges the **client-side seed catalog** with at most **500 admin products** (`.limit(500)` at line 86), all loaded into the browser. That design can't scale; it has to move to server-side search.

### The architecture
1. **One `products` table as the cache of everything we've seen.** Rows are upserted from Etsy sync, eBay Browse, DataForSEO Merchant and Amazon.
   - Columns: `source`, `source_id`, `title`, `price`, `currency`, `image`, `retailer_url`, `rating`, `review_count`, `category`, `gift_score`, `last_seen_at`.
   - Unique on (`source`, `source_id`).
   - Live provider searches (which already happen for Gift AI and second-hand) **write their results back** to this table, so the catalog grows by itself with real, priced items. That's the honest path to hundreds of thousands, and eventually a million.
2. **Postgres full-text plus trigram search** in Supabase: a `tsvector` generated column, GIN index, `pg_trgm` on the title.
   - Search goes through one `?action=catalog_search&q=&cat=&min=&max=&sort=&cursor=` branch on `api/metadata.ts`. No new function.
   - Keyset pagination, 24 per page.
   - The client never downloads the whole catalog.
3. **"Best for your max price" ranking.** `gift_score` combines rating × log(review_count), price closeness to the user's max (just under the max beats far cheaper), seasonal boost and source trust.
   - Computed in SQL or at upsert time.
   - **This is the core differentiator: the best gift at your price, not the cheapest.**
4. **Freshness:** a cron re-checks price and availability for the top items. Fold it into an existing cron, since we're limited to 2. Stale items (no longer seen in 30 days) are hidden.
5. **Marketplace UI:** infinite scroll with virtualization (only render visible rows). Filters become URL params so every filtered view is linkable.

### SEO
The site is a client-rendered Vite SPA, so crawlers need help.
- **Prerender** at build time: category pages, seasonal landing pages (`/gifts/christmas`, `/gifts/for-mom`, `/gifts/under-50`) and the **top about 5–20k product pages**, as static HTML with real title, description, `Product` JSON-LD (only real price and rating) and canonical URL. Do this with a small post-build script that queries Supabase. Not every row gets a page.
- **Sitemap index:** generate `sitemap-index.xml` plus chunked `sitemap-N.xml` files (at most 50k URLs each) at build time, and reference them in `public/robots.txt`.
- **Don't try to index 1M thin affiliate pages.** Google treats that as low quality and can demote the whole site. Index the best few thousand products plus rich "gift guide" pages ("Best gifts for teens who like gaming under $50"). Those rank, and they're exactly our positioning. The other items are searchable on-site but `noindex`.
- Images: `loading="lazy"`, width and height set, served from the retailer CDN.

---

## Suggested order and owners

| # | Phase | Owner | Size |
|---|---|---|---|
| 1 | Quick wins: NVIDIA, background fix, icicles | Abhi | S |
| 2 | Seasonal engine | Abhi | M |
| 3 | ★ Gift AI auto-people | Abhi (Atti for the server prompt) | M |
| 4 | ★ Search by people | Abhi | M |
| 5 | ★ AutoGift hide and reframe | Abhi | S |
| 7 | ★★ Buddy (steps 1–2 first, then the rest) | Abhi | L |
| 6 | Membership gift boxes and motion polish | Abhi | M |
| 8 | Brain upgrade | Abhi | S–M |
| 9 | Strip clutter | Team decision, then Abhi | S |
| 10 | Catalog scale and SEO | Atti | L |
| — | Customer evaluation | Atti | — |
| — | LinkedIn / Instagram intern post | Revant | — |

Build order for Sonnet: **1 → 9 (cuts) → 2 → 3 → 4 → 5 → 7 → 6 → 8**. Phase 10 belongs to Atticus; don't start it. Do the cuts early, so later phases build on the simpler site.

## Things the user (not the code) must do
- Decided: membership on with the existing Gold price; buddy named **Tag**; cut list approved (above).
- Still outstanding from before: Twilio keys in Vercel, Supabase SMTP via Resend, Stripe webhook events, rotating the leaked keys.
