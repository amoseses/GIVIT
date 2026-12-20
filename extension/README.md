# GIVIT for Chrome (prototype)

Tag, the gift-box buddy from givit.site, on the stores people already shop:
Amazon, Target, Walmart, Etsy and Best Buy.

- He walks and hops along the bottom of the page, steps off buttons and links so he never covers them, and holds still while you scroll.
- On a product page he offers to check whether it's cheaper elsewhere.
- Click him for a panel with the product he read from the page (name and price):
  - **Find it cheaper on GIVIT** opens givit.site's marketplace search for that product.
  - **Is this a good gift? Ask Gift AI** opens Gift AI with the product and price filled in.
  - **Who's it for? Open your people** opens the People page.
  - **Hide on this site** turns him off for that store only.
- The toolbar icon turns him on or off everywhere, and brings back sites you hid him on.

It makes no network requests of its own and reads only the page you're on. Everything opens givit.site in a new tab.

## Install (for the team, before it's on the Chrome Web Store)

1. Download the repo, or just this `extension` folder.
2. In Chrome, open `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the `extension` folder.
5. Open any Amazon product page. Tag drops in at the bottom of the screen.

After pulling changes, press the reload arrow on the GIVIT card in `chrome://extensions`, then refresh the store page.

## Files

| File | What it is |
|---|---|
| `manifest.json` | Which stores he runs on, and the only permission he uses (`storage`, for the on/off settings) |
| `content.js` | Tag himself: artwork, movement, speech bubble and panel, inside a sealed shadow DOM so store styles can't affect him |
| `popup.html`, `popup.js` | The toolbar popup: on/off and hidden sites |
| `icons/` | Rendered from the GIVIT mark |

## Next (extension v1, see `docs/brief`)

- Sign in with the givit.site account and save an item to a saved person.
- Show upcoming dates for your people.
- Real price comparison through store APIs, shown right in the panel.
- Publish to the Chrome Web Store. This needs a developer account (one-time $5 fee) and a privacy policy page covering the extension.
