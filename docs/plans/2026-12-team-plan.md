# GIVIT: who does what, and what we build next (winter 2026)

Written December 19, 2026 from the founders' call. Winter break is light work; full speed from mid-January.

---

## 1. Responsibilities

### Abhi
- Product and code on the site: Gift AI, Tag, Secret Santa, profiles.
- Merges pull requests. Revant opens PRs; Abhi reviews and merges, and Vercel deploys `main` to givit.site.
- Owns the plan in sections 3 to 5 below (site vs tool, connected profiles, the extension).
- Runs the Supabase SQL each time a change needs it (see section 6).

### Revant
- UI and layout work, keeping the current look: dark, minimal, technical.
- Works on a branch and opens a pull request for each change (one big PR or several, either is fine). Vercel builds a preview link for every PR, so Abhi can click through it before merging.
- Researches credits and accelerators (section 7): which programs we qualify for, what each gives, deadlines.
- Finds a use for the NVIDIA Inception credits (ask Atticus for access).
- Domain search (section 8).

### Atticus
- Hires 4 interns, US-based only:
  - **2 developers.** Smart, and very good at building with AI tools. Ask each for projects they have actually shipped, with links, and have them walk through one.
  - **2 marketing / growth.** Can make real ads, not just post reels. AI video tools (Higgsfield, Claude's video skills and similar) are welcome only if the result looks genuine, not AI-generated. Ask for a portfolio of ads or videos they made.
- Checks the Vercel environment variables (section 6), especially `GROQ_API_KEY`, which Gift AI depends on.
- Amazon (the integration Atticus raised on the call).
- Decides with Abhi whether the About page lists the three of us as "Founding team" without individual titles.

---

## 2. Already done this week
- New logo: vector gift-box mark and a custom GIVIT wordmark with matching diagonal slits.
- Tag moves on one coordinated timeline, steps off buttons and links, moves a little less often, and no longer jitters while the page scrolls.
- Fixed the dashboard jumping while scrolling (a line of text that grew as it typed).
- **Privacy fix:** every account's email, phone number and Stripe IDs were readable by anyone through the public Supabase key. The fix is in the code; **the SQL in section 6 must be run to close it.**

---

## 3. Site vs tool: the through line

Two surfaces, one memory.

| | **The site (givit.site)** | **The tool (browser extension + Tag)** |
|---|---|---|
| Job | Plan and remember | Act while you shop |
| Main things | People, dates, Gift AI, Secret Santa, Marketplace, membership | Price comparison, deals, "who is this for?", save to a person |
| When you use it | Weekly, before an occasion | Every time you are on a store page |

**The through line is the person.** Everything on both surfaces is attached to someone you saved:
- On the site you save Mom, her interests and her birthday.
- On Amazon, the extension says "Mom's birthday is in 12 days. This is $8 cheaper on Target" and offers "Save to Mom".
- Back on the site, Mom's profile shows what you saved for her, and Gift AI uses it next time.

So the Marketplace is not a separate store; it is where the tool's finds land, sorted by person. Tag is the same character in both places, which makes it feel like one product.

**Copy line to test:** "GIVIT remembers who you're shopping for, and finds it cheaper wherever you shop."

---

## 4. Connected profiles and Secret Santa

### What exists today
- Secret Santa groups, participants and a private draw (`secret_santa_*` tables). The organizer adds people by email, and only people who already have a GIVIT account can be added.
- Saved people (`gift_recipients`) are private notes about someone; they are not linked to that person's own account.

### What to build
1. **Public profile, opt-in.** Each account gets a handle (`givit.site/u/maya`) and chooses what is shown: name, photo, interests, wishlist, sizes. Nothing is public by default.
2. **Connections.** "Add Maya" sends a request; once accepted, your saved person "Maya" is linked to her account and her own wishlist and interests flow into your notes (read only). Keep your private notes private.
3. **Join a group by link or QR code.**
   - The organizer gets a join link and a QR code (`givit.site/join/<code>`).
   - Scanning it opens the group; signed-out guests sign up first and come straight back.
   - Joining creates their participant row themselves, so the organizer is not typing everyone's email.
   - Everyone fills in their own wishlist; the draw stays secret from the organizer, as it is today.
4. **Run by the group, not one person.** Any member can see the member list and the date; the organizer can hand off ownership; reminders go to everyone.

### Database changes (Supabase)
- `profiles`: `handle` (unique), `is_public`, `public_fields` (which fields to show).
- `connections`: `requester_id`, `addressee_id`, `status` (pending, accepted, blocked).
- `gift_recipients`: `linked_user_id` (nullable), filled in when a connection is accepted.
- `secret_santa_groups`: `join_code` (random, revocable), `join_open` (on/off).
- An RPC `join_secret_santa(code)` that adds the caller to the group, so the join works under row-level security.

### Order
QR join first (smallest, most visible, perfect for holiday parties), then public profiles, then connections.

---

## 5. The browser extension

**Goal:** the "tool" half of section 3. Chrome first (Manifest V3); Edge accepts the same build.

### Version 1 (2 to 3 weeks of work)
- **On a product page** (Amazon, Target, Walmart, Etsy, Best Buy to start): reads the product title and price from the page and shows a small Tag panel:
  - the same item cheaper elsewhere, using the live listing search GIVIT already has;
  - "Save to a person", picked from your saved people;
  - upcoming dates for your people.
- **Sign-in:** reuses the givit.site session through a one-time link, with no separate password.
- **Saves go to the same Supabase tables** as the site, so everything shows up on the person's profile.

### Later
- Price-drop alerts on saved items.
- Auto-apply coupon codes.
- Gift wrap / ship-to-recipient at checkout where the store supports it.

### Watch out for
- **Store terms.** Read only the page the user is on and never scrape in bulk; use official APIs (Amazon PA-API, eBay, Etsy) for price comparison.
- **Chrome Web Store review.** Ask for the narrowest permissions (only the stores we support, not "all sites"), and have a privacy policy page that covers the extension.
- **Affiliate disclosures** if we earn on clicks.

---

## 6. Setup checklist (Supabase and Vercel)

### Supabase SQL to run (SQL editor, in order)
1. **Lock down profiles.** The `LOCK DOWN PROFILES` section at the end of `artifacts/givit-platform/src/lib/supabase/admin-schema.sql`. **Do this first.**
2. **Photos for saved people.** The `PHOTOS FOR SAVED PEOPLE` section (`photo_url` column), if not already run.

### Vercel environment variables (Atticus)
Gift AI and the rest of the site read these. Each should exist in Production, with no stray quotes or spaces:

| Area | Variables |
|---|---|
| Gift AI (required) | `GROQ_API_KEY` |
| Database | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET` |
| Payments | `VITE_STRIPE_PUBLISHABLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` |
| Email and texts | `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` or `TWILIO_MESSAGING_SERVICE_SID`, `SMS_INBOUND_SECRET` |
| Listings | `ETSY_API_KEY`, `ETSY_SHARED_SECRET`, `EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET`, `EBAY_CAMPAIGN_ID`, `DATAFORSEO_LOGIN`, `DATAFORSEO_PASSWORD` |
| Push and calendar | `VITE_VAPID_PUBLIC_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `GOOGLE_CALENDAR_CLIENT_ID`, `GOOGLE_CALENDAR_CLIENT_SECRET` |
| Other | `CRON_SECRET`, `NEXT_PUBLIC_APP_URL` (set to `https://givit.site`) |

**Quick test after any change:** redeploy, open givit.site/gift, ask for a gift. An answer with reasons means `GROQ_API_KEY` works.

### Where data lives
Supabase (Postgres) is the database for everything: accounts, people, dates, groups. A spreadsheet would not be safe or fast enough for this. For a spreadsheet view, export a table from the Supabase table editor as CSV. If we want a live sheet later, a read-only admin export endpoint is about a day of work.

---

## 7. Credits and accelerators (Revant to research)

We already have NVIDIA Inception, AWS Activate and Microsoft for Startups. These are worth checking. **Programs change their terms often, so confirm eligibility and amounts on each official page before applying.**

### Cloud and tool credits
- **Google for Startups Cloud Program.** Google Cloud credits.
- **Cloudflare for Startups.**
- **Stripe** partner perks for startups.
- AI model providers' startup programs (Anthropic, OpenAI, Groq): credits would directly cut Gift AI's cost.
- Startup plans on tools we already use (Vercel, Supabase): ask whether they have a credit or discount program.

### Accelerators and student-founder programs
- **Y Combinator.** Batches several times a year; applications are free.
- **Techstars.**
- **Pear VC (PearX).**
- **Z Fellows.**
- **Neo.**
- Our own university's incubator or venture fund, if any.

### NVIDIA Inception credits
Ideas to evaluate: host an open model for Gift AI's recommendations or for embeddings (find similar products, match products to a person's interests). Use the training-course credits for the two developer interns. Get the exact benefits list from Atticus.

**Deliverable:** a short table (program, what it gives, eligibility, deadline, link) in this folder.

---

## 8. Domain
`givit.site` stays for now. Options to check for availability and price:

| Candidate | Note |
|---|---|
| `givit.ai` | |
| `givit.app` | |
| `givit.gift` | .gift is a real top-level domain |
| `getgivit.com` | |
| `trygivit.com` | |
| `usegivit.com` | |

Keep `givit.site` redirecting to whichever we pick. URLs are lowercase only, so "GIVIT" in capitals has to be the logo, not the domain.

---

## 9. Ideas parked for later
- **Clothing gifts based on what someone already owns.** It needs a wardrobe or sizes field on a person's profile; it fits naturally once profiles (section 4) exist.
- **A structured intern program** once there is a product to show.
