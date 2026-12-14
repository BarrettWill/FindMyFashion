// Poshmark adapter: reads the public search page sorted by "Just In", which
// Poshmark renders with the listings already in it. It's fetched without the
// user's cookies (sendCookies: false), so checks are never tied to their
// Poshmark account, and only each listing's title, price, size, photo, link
// and new-with-tags badge are read: nothing about sellers.

import { parsePrice } from './ebay.js';
import { sizeFieldMatches } from '../core/sizes.js';

const DOMAINS = {
  'poshmark.com': 'USD',
  'poshmark.ca': 'CAD',
};

// Poshmark's site for the user's own country: Canada from the browser's
// language, otherwise the US site.
export function resolveDomain(domain) {
  if (DOMAINS[domain]) return domain;
  if (domain === 'ebay.ca') return 'poshmark.ca';
  const lang = globalThis.navigator?.language || 'en-US';
  return /-CA$/i.test(lang) ? 'poshmark.ca' : 'poshmark.com';
}

// Poshmark's search can't leave words out, so excluded words are only
// filtered from titles afterwards (by the scheduler). "New" asks Poshmark
// for new-with-tags listings; "Used" has no filter there, so new-with-tags
// listings are dropped afterwards instead.
function buildSearchUrl(search, keywords = search.keywords) {
  const domain = resolveDomain(search.domain);
  const url = new URL(`https://${domain}/search`);
  url.searchParams.set('query', keywords);
  url.searchParams.set('sort_by', 'added_desc');
  url.searchParams.set('type', 'listings');
  // Whole dollars only; the exact cap is applied afterwards (matches).
  if (search.maxPrice != null) url.searchParams.append('price[]', `-${Math.ceil(search.maxPrice)}`);
  if (search.condition === 'new') url.searchParams.set('condition', 'nwt_and_ret');
  return url.toString();
}

const HAS_LISTINGS = /href="\/listing\/[^"]*-[0-9a-f]{24}"/;

function detectBlock(html) {
  if (/Just a moment|challenge-platform|px-captcha|captcha-delivery/i.test(html) && !HAS_LISTINGS.test(html)) {
    return 'Poshmark is showing a bot check. Open Poshmark in a tab, then choose Refresh. If it keeps happening, Poshmark may be limiting automated checks.';
  }
  return null;
}

// Whether a listing in the feed is still for sale, from its own page, which
// says so in a tag for the listing: "instock" or "oos" (sold out).
function listingStatus(html, httpStatus) {
  if (httpStatus === 404 || httpStatus === 410) return 'ended';
  if (/Just a moment|challenge-platform|px-captcha|captcha-delivery/i.test(html) && !/product:availability/.test(html)) return null;
  const tag = html.match(/property="product:availability"\s+content="([a-z]+)"/i)?.[1]?.toLowerCase();
  if (tag === 'oos') return 'sold';
  if (tag === 'instock') return 'available';
  return null;
}

// An empty search still shows the sort menu, just with no listings.
function isEmptyResult(html) {
  return /sort-by__menu-row/.test(html) && !HAS_LISTINGS.test(html);
}

const text = (node) => node?.textContent.replace(/\s+/g, ' ').trim() || '';

function parse(doc, search) {
  const domain = resolveDomain(search.domain);
  const currency = DOMAINS[domain];
  const byId = new Map();

  for (const tile of doc.querySelectorAll('.tiles_container__tile--redesign')) {
    const href = tile.querySelector('a[href^="/listing/"]')?.getAttribute('href') || '';
    const id = href.match(/-([0-9a-f]{24})(?:[?#]|$)/)?.[1];
    if (!id || byId.has(id)) continue;

    const title = text(tile.querySelector('.tile-grid-redesign__title')) || tile.querySelector('img[alt]')?.getAttribute('alt') || '';
    if (!title) continue;
    const priceText = text(tile.querySelector('.tile-grid-redesign__price-current'));
    // Photos further down the page load later, so their address is in data-src.
    const img = tile.querySelector('.tile-grid-redesign__covershot img');
    const image = img?.getAttribute('src') || img?.getAttribute('data-src') || null;
    const nwt = !!tile.querySelector('[aria-label="NWT"], .tile-grid-redesign__condition-nwt');

    byId.set(id, {
      id,
      site: 'poshmark',
      title,
      price: parsePrice(priceText),
      priceText,
      currency,
      image: image && image.startsWith('http') ? image : null,
      url: `https://${domain}${href.split(/[?#]/)[0]}`,
      condition: nwt ? 'New with tags' : null,
      size: text(tile.querySelector('.tile-grid-redesign__size')) || null,
    });
  }
  return [...byId.values()];
}

function matches(listing, search) {
  if (search.maxPrice != null && listing.price != null && listing.price > search.maxPrice) return false;
  if (search.condition === 'used' && listing.condition === 'New with tags') return false;
  // Poshmark shows each listing's size, so the filter checks that.
  return sizeFieldMatches(listing.size, search.sizes);
}

export const poshmark = {
  id: 'poshmark',
  name: 'Poshmark',
  domains: DOMAINS,
  resolveDomain,
  sendCookies: false,
  buildSearchUrl,
  detectBlock,
  isEmptyResult,
  parse,
  matches,
  listingStatus,
};
