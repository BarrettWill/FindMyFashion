// Every marketplace is a SiteAdapter. Adding a site = write one adapter file
// and register it below. The scheduler, store, notifier and popup never
// reference a specific site.
//
// @typedef {Object} Search
// @property {string}  id
// @property {string}  site        adapter id, e.g. "ebay"
// @property {string}  keywords
// @property {string[]} [alsoKeywords] other names for the item; each is searched too
// @property {string[]} [exclude]      skip listings whose title mentions any of these
// @property {number|null} maxPrice
// @property {"any"|"new"|"used"} condition
// @property {string}  domain      site-specific region, e.g. "ebay.co.uk"
// @property {boolean} paused
// @property {boolean} seeded      false until the first poll has marked existing results as seen
//
// @typedef {Object} Listing
// @property {string}  id          stable per-site listing id
// @property {string}  site
// @property {string}  title
// @property {number|null} price
// @property {string}  priceText   as shown on the site
// @property {string|null} image
// @property {string}  url
// @property {string|null} condition
//
// @typedef {Object} SiteAdapter
// @property {string}   id
// @property {string}   name
// @property {Object<string,string>} domains          domain -> currency code
// @property {(s: Search) => string} buildSearchUrl  newest-first search URL
// @property {(html: string) => string|null} detectBlock  user-facing reason if the page is a bot check
// @property {(html: string) => boolean} isEmptyResult    true when the page legitimately has no matches
// @property {(doc: Document, s: Search) => Listing[]} parse   runs in the offscreen document (needs DOMParser)
// @property {(l: Listing, s: Search) => boolean} matches     final client-side filter

import { ebay } from './ebay.js';

export const SITES = { [ebay.id]: ebay };

// Shown in the popup's site picker as disabled until their adapters exist.
export const COMING_SOON = [
  { id: 'vinted', name: 'Vinted' },
  { id: 'mercari', name: 'Mercari' },
  { id: 'depop', name: 'Depop' },
];

export function getSite(id) {
  const site = SITES[id];
  if (!site) throw new Error(`Unknown site: ${id}`);
  return site;
}
