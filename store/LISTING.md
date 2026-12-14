# Store listing

Text to paste into the Chrome Web Store and Firefox Add-ons forms. The images are in this folder: `screenshot-1.png` to `screenshot-3.png` (1280×800), `promo-small.png` (440×280, Chrome only) and `store-icon.png` (128×128, the store icon; the toolbar keeps the lime splat). `make-images.html` is what they're made from.

Privacy policy link for both stores: https://github.com/BarrettWill/FindMyFashion/blob/main/PRIVACY.md

## Name

Find My Fashion

## Summary

Chrome takes this from the manifest's description (132 characters at most). Use the same text for Firefox's summary.

> Save a search and get a desktop alert as soon as a new eBay, Vinted or Poshmark listing matches it. Checks every minute.

## Description

> Looking for something second-hand? Find My Fashion watches eBay, Vinted and Poshmark for you, so you hear about the good listings before everyone else.
>
> Save a search, like "carhartt detroit jacket" under $90, and Find My Fashion checks eBay, Vinted and Poshmark every minute. When something new matches, a desktop alert pops up in the corner of your screen. Click it to go straight to the listing.
>
> WHAT YOU CAN DO
> • Save up to 25 searches, each with a max price, a condition (new or used), sizes, other names for the item, and words to leave out
> • Get a desktop alert for every new match, and see a count on the toolbar icon
> • See every match in one New feed, newest first, with photo, price and how long ago it was listed
> • See which listings have sold since they were found (eBay and Poshmark)
> • Pin listings to keep them in a Pinned tab
> • Pause a search without deleting it
> • Switch to a black background
> • Your searches follow you to other computers signed in to the same browser account
>
> GOOD TO KNOW
> • It only alerts you to listings posted after you save a search, never the ones already there.
> • It searches eBay worldwide, including sellers abroad who ship to you, and Vinted and Poshmark for your country.
> • Desktop notifications need to be on for your browser in your computer's settings. Use "Send a test notification" in the settings menu to check.
> • No account and no sign-up. Find My Fashion doesn't collect or share any data: everything stays in your browser.
>
> Mercari and Depop are coming next.
>
> Find My Fashion isn't made by or affiliated with eBay, Vinted or Poshmark.

## Store icon

Upload `store-icon.png`: in Chrome's **Store listing** tab under **Store icon**, and in Firefox's listing under **Icon** (otherwise Firefox shows the toolbar icon from the zip). It's drawn in `store-icon.svg`.

## Category

- Chrome: **Shopping**
- Firefox: **Shopping**

## Contact

wfbarrett.nyc@gmail.com (support email for both stores)

---

## Chrome Web Store: Privacy practices tab

### Single purpose

> Find My Fashion checks eBay, Vinted and Poshmark for new listings that match the user's saved searches and alerts them with desktop notifications.

### Permission justifications

**alarms**
> Runs a check every 30 seconds so each saved search is looked up on eBay, Vinted and Poshmark about once a minute, even when the popup is closed.

**notifications**
> Shows a desktop notification when a new eBay, Vinted or Poshmark listing matches one of the user's saved searches. Clicking it opens the listing.

**offscreen**
> Chrome's background service worker can't read HTML. The extension opens an offscreen document only to parse the eBay, Vinted or Poshmark search results page it fetched, so it can find the listings in it.

**storage**
> Saves the user's searches and settings (synced to their own browser account), and stores the listings already seen so the user isn't alerted twice.

**Host permissions (ebay.com, ebay.co.uk, ebay.de, ebay.fr, ebay.it, ebay.es, ebay.ca, ebay.com.au, vinted.com, vinted.co.uk, vinted.fr, vinted.de, vinted.it, vinted.es, poshmark.com, poshmark.ca)**
> Needed to load eBay's, Vinted's and Poshmark's search results pages for the user's saved searches and read the new listings from them. Vinted and Poshmark pages are fetched without the user's cookies, and only each listing's title, price, size, photo, link and condition are read. The extension doesn't read or change any page the user visits, and contacts no other site.

### Remote code

**No, I am not using remote code.** All code is in the extension package.

### Data usage

Tick **none** of the data types: the extension collects none of them. The searches and listings it stores never leave the user's browser (apart from the browser's own sync).

Tick all three certifications:
- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

---

## Firefox Add-ons

- **Summary**: the same as above.
- **Description**: the same as above.
- **Tags**: shopping, ebay, alerts, notifications, second-hand
- **Support email**: wfbarrett.nyc@gmail.com
- **Privacy policy**: paste the text of `PRIVACY.md`, or link to it.
- **Data collection**: the manifest already declares that no data is collected (`data_collection_permissions: none`).

### Notes to reviewer

> No build step and no minified code: the uploaded files are the source. The extension fetches eBay's, Vinted's and Poshmark's public search results pages (the host permissions) for the user's saved searches, parses them, and shows a notification for new matches. It contacts no other server.

---

## Making the package to upload

Zip the extension files only, with `manifest.json` at the top level of the zip:

- `manifest.json`
- `icons/`
- `offscreen/`
- `popup/` (you can leave out `popup/mock.js` and `popup/mock-photos/`, which are only for the design preview)
- `src/`

Leave out `store/`, `tools/`, `README.md`, `PRIVACY.md` and `.gitignore`.

Before each new upload, raise `version` in `manifest.json` (for example 0.1.0 to 0.1.1). Both stores refuse a version number they've already seen.
