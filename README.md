# Find My Fashion

A browser extension for Firefox and Chrome that watches eBay, Vinted and Poshmark for you and pops up a desktop alert when a new listing matches something you're looking for. Save a search like "carhartt detroit jacket" under $90, and it checks every minute so you see new listings before everyone else.

Mercari and Depop are planned next.

## What it does

- **Saved searches**: up to 5 at once (the paid desktop app watches up to 25). Each has keywords, other names for the item, words to leave out, sizes, a max price and a condition (any, new or used). Sizes are matched on the size Vinted and Poshmark give each listing, and on the title for eBay. Pause one without deleting it, or click its bell to turn off its desktop alerts while it keeps filling the feed.
- **Checks every minute**: searches all of eBay, including sellers abroad who ship to you, and Vinted and Poshmark for your country. Vinted and Poshmark are checked without your sign-in there, so checks are never tied to your accounts.
- **Desktop alerts**: a pop-up in the corner of your screen for each new match, and a count of new listings on the toolbar icon. Alerts only cover listings posted after you saved the search, never the ones already there.
- **New feed**: every match in one list, newest first, with photo, price and how long ago it was listed. Titles are trimmed of seller filler like "RARE!!" and "FAST SHIPPING".
- **Sold**: eBay and Poshmark listings in the feed are rechecked every 15 minutes for their first 3 days, and marked **Sold** once they sell (or **Ended** if taken down without selling). Vinted listings aren't, because Vinted's listing pages block automated checks.
- **Pins**: pin any listing to keep it in the Pinned tab until you unpin it, even after it leaves the feed. The feed's filter has a Pinned option too. Pinned eBay and Poshmark listings are checked for Sold for two weeks.
- **Settings**: a menu in the top left with a black background option, desktop alerts on or off, and a test alert button.
- **Syncs**: your searches and the black background setting follow you to other computers signed in to the same Firefox or Google account. No separate account needed, and nothing is sent anywhere except your browser's own sync.

## Install it

It isn't in the browser add-on stores yet, so you load it from this folder.

**Chrome**
1. Download this repo (**Code** > **Download ZIP**) and unzip it, or clone it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Choose **Load unpacked** and pick the `FindMyFashion` folder.
4. Pin Find My Fashion from the extensions (puzzle piece) menu, open it and add a search.

**Firefox**
1. Open `about:debugging#/runtime/this-firefox`.
2. Choose **Load Temporary Add-on** and pick `manifest.json` in the folder.
3. Pin Find My Fashion and open it. If it asks for access, choose **Allow access to eBay, Vinted and Poshmark**.

Firefox removes a temporary add-on when it restarts, so you'll need to load it again.

**Not seeing alerts?** Desktop notifications must be on for your browser in Windows (or macOS) settings. Use **Send a test notification** in the settings menu to check.

**After updating** (pulling or downloading a new version), reload the extension: the reload arrow on its card in `chrome://extensions`, or **Reload** in Firefox's `about:debugging`. The toolbar icon and code only change after a reload.

## For developers

No build step: the extension runs straight from the source files.

### How it works

- `src/background.js`: a 30-second heartbeat (`chrome.alarms`) that runs the scheduler, plus the test alert.
- `src/core/scheduler.js`: picks due searches (each at most once a minute), spaces requests to a site 4 s apart, skips listings it has seen, and alerts.
- `src/core/parser-bridge.js` and `offscreen/`: Chrome's service worker has no `DOMParser`, so HTML is parsed in an offscreen document. Firefox runs a background page and parses in place.
- `src/core/store.js`: search definitions and the theme go in `chrome.storage.sync`, one item per search. Seen listings, the feed, checking state, site health and the desktop alerts switch stay in `chrome.storage.local`, so each computer checks on its own. Changing a search's criteria resets its seen listings.
- `src/core/notifier.js`: desktop notifications and the toolbar badge (dark green, "99+" above 99).
- `src/core/titles.js`: trims seller filler from listing titles for the feed and alerts.
- `src/sites/`: one adapter per marketplace.
- `popup/`: the UI. Opened as a normal web page, it uses sample data from `mock.js` (`?state=empty`, `?state=new`, `?state=blocked`), so you can design it in any browser.

### Look and feel

- **Font**: Nunito, bundled in `popup/fonts/` under the SIL Open Font License so it works offline.
- **Colours**: lime splats (`#8DC63F`) with dark green labels, on both the white and the black background. They're CSS variables at the top of `popup/popup.css`.
- **Splats**: the shapes behind buttons and the selected tab, and the toolbar icon, come from `tools/make-splats.mjs`. Run `node tools/make-splats.mjs` to redraw them, and change a `seed` for a different shape. The SVGs in `popup/splats/` are CSS masks, so their colour comes from `popup.css`. The PNGs in `icons/` were rendered from `popup/splats/icon.svg` in lime. The store icon is separate: `store/store-icon.png`, drawn in `store/store-icon.svg`.

### Renaming

The product name lives in two places: `APP_NAME` in `src/brand.js` (everything the popup shows) and `name` plus `action.default_title` in `manifest.json` (the browser's toolbar and extension list).

### Store listing

The store text, permission explanations, images and packaging steps are in [`store/LISTING.md`](store/LISTING.md).

### Add a marketplace

1. Copy `src/sites/ebay.js` to `src/sites/<site>.js` and implement the `SiteAdapter` contract documented in `src/sites/registry.js`: `buildSearchUrl`, `detectBlock`, `isEmptyResult`, `parse`, `matches`.
2. Register it in `SITES` in `registry.js` and remove it from `COMING_SOON`.
3. Add the site's domains to `host_permissions` in `manifest.json`.

Nothing else changes: the scheduler, store, notifier and popup work with any site.

## Privacy

Find My Fashion collects no data: everything stays in your browser. See the [privacy policy](PRIVACY.md).

## Contact

wfbarrett.nyc@gmail.com

## Copyright

Copyright © 2026 Will Barrett. All rights reserved. The code is public to read, but it may not be copied, changed or reused without permission.
