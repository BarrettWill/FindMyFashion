# Tagwatch (dev)

Chrome extension (Manifest V3) that alerts you on your desktop to new eBay listings. Built so other marketplaces plug in as one file each.

## Load it in Chrome

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Choose **Load unpacked** and pick this `tagwatch` folder.
3. Pin Tagwatch, open it, and add a search.

The first check marks everything already listed as seen. Alerts start with listings posted after that.

## How it works

- `src/background.js`: a 30-second heartbeat (`chrome.alarms`) that runs the scheduler.
- `src/core/scheduler.js`: picks due searches (each at most once a minute), spaces requests to a site 4 s apart, dedupes, alerts.
- `src/core/parser-bridge.js` + `offscreen/`: service workers have no `DOMParser`, so HTML is parsed in an offscreen document.
- `src/core/store.js`: searches, seen IDs, feed and site health in `chrome.storage.local`. Nothing leaves the device.
- `src/core/notifier.js`: desktop notifications and the badge count.
- `src/sites/`: one adapter per marketplace.
- `popup/`: the UI. Opened as a normal web page, it uses sample data from `mock.js` (`?state=empty`, `?state=new`, `?state=blocked`).

## Add a marketplace

1. Copy `src/sites/ebay.js` to `src/sites/<site>.js` and implement the `SiteAdapter` contract documented in `src/sites/registry.js`: `buildSearchUrl`, `detectBlock`, `isEmptyResult`, `parse`, `matches`.
2. Register it in `SITES` in `registry.js` and remove it from `COMING_SOON`.
3. Add the site's domains to `host_permissions` in `manifest.json`.

Nothing else changes: the scheduler, store, notifier and popup are site-agnostic.
