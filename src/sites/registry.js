// Every marketplace is a SiteAdapter. Adding a site = write one adapter file
// and register it below. The scheduler, store, notifier and popup never
// reference a specific site.
//
// @typedef {Object} Search
// @property {string}  id
// @property {string}  site        adapter id, e.g. "ebay", or "all" for every site
// @property {string}  keywords
// @property {string[]} [alsoKeywords] other names for the item; each is searched too
// @property {string[]} [exclude]      skip listings whose title mentions any of these
// @property {string[]} [sizes]        keep only listings in one of these sizes (see core/sizes.js)
// @property {number|null} maxPrice
// @property {"any"|"new"|"used"} condition
// @property {string}  domain      "any" (the user's own country site, items from anywhere that ship to them), or a country site such as "ebay.co.uk" on searches saved before the Region option was removed
// @property {boolean} paused
// @property {boolean} [alerts]    false to skip desktop alerts for this search (it still fills the feed)
// @property {boolean} seeded      false until the first poll has marked existing results as seen
// @property {Object<string,boolean>} [seededOn]  per site, for "all" searches
// @property {Object<string,number>}  [checkedOn] last check per site, for "all" searches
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
// @property {string|null} [size]  the listing's own size, on sites that give one
// @property {'sold'|'ended'} [status]  set on feed rows once the listing sells or is taken down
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
// @property {boolean} [sendCookies]  false to fetch without the user's cookies for the site (default true)
// @property {(html: string, httpStatus: number) => 'sold'|'ended'|'available'|null} [listingStatus]
//           reads a listing's own page, so the feed can mark it Sold; sites without it aren't rechecked

import { ebay } from './ebay.js';
import { vinted } from './vinted.js';
import { poshmark } from './poshmark.js';

export const SITES = { [ebay.id]: ebay, [vinted.id]: vinted, [poshmark.id]: poshmark };

// Shown in the popup's site picker as disabled until their adapters exist.
export const COMING_SOON = [
  { id: 'mercari', name: 'Mercari' },
  { id: 'depop', name: 'Depop' },
];

export const ALL_SITES = 'all';

// The sites a search covers: one, or every registered site for "all", so a
// marketplace added later is picked up by existing "all" searches.
export const sitesFor = (search) => (search.site === ALL_SITES ? Object.keys(SITES) : [search.site]);

export function getSite(id) {
  const site = SITES[id];
  if (!site) throw new Error(`Unknown site: ${id}`);
  return site;
}
