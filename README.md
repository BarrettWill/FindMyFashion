# Find My Fashion (dev)

Browser extension (Manifest V3) for Firefox and Chrome that alerts you on your desktop to new eBay listings. Built so other marketplaces plug in as one file each.

## Load it in Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Choose **Load Temporary Add-on** and pick `manifest.json` in this folder.
3. Pin Find My Fashion from the extensions (puzzle piece) menu and open it. If it says it needs access to eBay, choose **Allow access to eBay**.

A temporary add-on is removed when Firefox restarts. After pulling changes, choose **Reload** on its card in `about:debugging`.

## Load it in Chrome

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Choose **Load unpacked** and pick this `FindMyFashion` folder.
3. Pin Find My Fashion, open it, and add a search.

The first check marks everything already listed as seen. Alerts start with listings posted after that.

## How it works

- `src/background.js`: a 30-second heartbeat (`chrome.alarms`) that runs the scheduler.
- `src/core/scheduler.js`: picks due searches (each at most once a minute), spaces requests to a site 4 s apart, dedupes, alerts.
- `src/core/parser-bridge.js` + `offscreen/`: Chrome's service worker has no `DOMParser`, so HTML is parsed in an offscreen document. Firefox runs a background page and parses in place.
- `src/core/store.js`: search settings and the theme in `chrome.storage.sync`, so they follow the user to other computers signed in to the same Firefox or Google account. Seen IDs, the feed, checking state and site health stay in `chrome.storage.local`, so each computer checks on its own. Nothing goes anywhere but the browser's own sync.
- `src/core/notifier.js`: desktop notifications and the badge count.
- `src/sites/`: one adapter per marketplace.
- `popup/`: the UI. Opened as a normal web page, it uses sample data from `mock.js` (`?state=empty`, `?state=new`, `?state=blocked`).

## Renaming

The product name lives in two places: `APP_NAME` in `src/brand.js` (everything the popup shows) and `name` plus `action.default_title` in `manifest.json` (the browser's toolbar and extension list).

## Splats

The paint splats behind buttons and the selected tab, and the toolbar icon, come from `tools/make-splats.mjs`. Run `node tools/make-splats.mjs` to redraw them; change a `seed` to get a different shape. The SVGs land in `popup/splats/` and are used as CSS masks, so their colour is set in `popup.css`. The PNG icons in `icons/` were rendered from `popup/splats/icon.svg`, in the light-theme splat lime (`#8DC63F`).

## Add a marketplace

1. Copy `src/sites/ebay.js` to `src/sites/<site>.js` and implement the `SiteAdapter` contract documented in `src/sites/registry.js`: `buildSearchUrl`, `detectBlock`, `isEmptyResult`, `parse`, `matches`.
2. Register it in `SITES` in `registry.js` and remove it from `COMING_SOON`.
3. Add the site's domains to `host_permissions` in `manifest.json`.

Nothing else changes: the scheduler, store, notifier and popup are site-agnostic.
