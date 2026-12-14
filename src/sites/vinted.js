// Vinted adapter: reads the public catalog page sorted by newest, which
// Vinted renders with the listings already in it. It's fetched without the
// user's cookies (sendCookies: false), so checks are never tied to their
// Vinted account, and only each listing's title, price, photo, link and
// condition are read: nothing about sellers.

import { parsePrice } from './ebay.js';
import { sizeFieldMatches } from '../core/sizes.js';

const DOMAINS = {
  'vinted.com': 'USD',
  'vinted.co.uk': 'GBP',
  'vinted.fr': 'EUR',
  'vinted.de': 'EUR',
  'vinted.it': 'EUR',
  'vinted.es': 'EUR',
};

// The Vinted site for the user's own country, from the browser's language,
// so prices come in their currency. Vinted's US site is the fallback.
const LANGUAGE_DOMAINS = {
  'en-GB': 'vinted.co.uk', 'en-IE': 'vinted.co.uk',
  de: 'vinted.de', fr: 'vinted.fr', it: 'vinted.it', es: 'vinted.es',
};

export function resolveDomain(domain) {
  if (DOMAINS[domain]) return domain;
  // Searches saved before the Region option was removed may name an eBay
  // country site: use the same country on Vinted when it has one.
  const twin = typeof domain === 'string' && domain.replace(/^ebay\./, 'vinted.');
  if (DOMAINS[twin]) return twin;
  const lang = globalThis.navigator?.language || 'en-US';
  return LANGUAGE_DOMAINS[lang] || LANGUAGE_DOMAINS[lang.split('-')[0]] || 'vinted.com';
}

// Vinted's status_ids: 6 new with tags, 1 new without tags, 2 very good,
// 3 good, 4 satisfactory.
const CONDITION_IDS = { new: ['6', '1'], used: ['2', '3', '4'] };

// Vinted's search has no way to leave words out, so excluded words are only
// filtered from titles afterwards (by the scheduler).
function buildSearchUrl(search, keywords = search.keywords) {
  const domain = resolveDomain(search.domain);
  const url = new URL(`https://www.${domain}/catalog`);
  url.searchParams.set('search_text', keywords);
  url.searchParams.set('order', 'newest_first');
  if (search.maxPrice != null) {
    url.searchParams.set('price_to', String(search.maxPrice));
    url.searchParams.set('currency', DOMAINS[domain]);
  }
  for (const id of CONDITION_IDS[search.condition] ?? []) url.searchParams.append('status_ids[]', id);
  return url.toString();
}

function detectBlock(html) {
  if (/captcha-delivery\.com|geo\.captcha/i.test(html) && !/data-testid="product-item-id-\d+"/.test(html)) {
    return 'Vinted is showing a bot check. Open Vinted in a tab, then choose Refresh. If it keeps happening, Vinted may be limiting automated checks.';
  }
  return null;
}

function isEmptyResult(html) {
  return /data-testid="search-empty-state"/.test(html);
}

// Each result's link carries a hidden label like "Black Carhartt Jacket,
// brand: Carhartt, condition: Very good, size: XXL, 110.00 $, 116.20 $".
// The title is the part before the details.
function titleFrom(label) {
  return label.replace(/,\s*(brand|condition|size):[\s\S]*$/i, '').replace(/\s+/g, ' ').trim();
}

function parse(doc, search) {
  const domain = resolveDomain(search.domain);
  const currency = DOMAINS[domain];
  const byId = new Map();

  for (const box of doc.querySelectorAll('[data-testid^="product-item-id-"]')) {
    const match = box.getAttribute('data-testid').match(/^product-item-id-(\d+)$/);
    if (!match) continue; // a part of a result, not the result itself
    const id = match[1];
    if (byId.has(id)) continue;

    const link = box.querySelector(`[data-testid="product-item-id-${id}--overlay-link"]`);
    const label = link?.querySelector('[title]')?.getAttribute('title') || link?.textContent || '';
    const title = titleFrom(label);
    if (!title) continue;

    const priceText = box.querySelector(`[data-testid="product-item-id-${id}--price-text"]`)?.textContent.trim() || '';
    const img = box.querySelector(`[data-testid="product-item-id-${id}--image--img"]`);
    const image = img?.getAttribute('src') || null;
    const condition = label.match(/condition:\s*([^,]+)/i)?.[1].trim() || null;
    const size = label.match(/size:\s*([^,]+)/i)?.[1].trim() || null;

    byId.set(id, {
      id,
      site: 'vinted',
      title,
      price: parsePrice(priceText),
      priceText,
      currency,
      image: image && image.startsWith('http') ? image : null,
      url: `https://www.${domain}/items/${id}`,
      condition,
      size,
    });
  }
  return [...byId.values()];
}

function matches(listing, search) {
  if (search.maxPrice != null && listing.price != null && listing.price > search.maxPrice) {
    return false;
  }
  // Vinted gives every listing a size, so the filter checks that.
  return sizeFieldMatches(listing.size, search.sizes);
}

export const vinted = {
  id: 'vinted',
  name: 'Vinted',
  domains: DOMAINS,
  resolveDomain,
  sendCookies: false,
  buildSearchUrl,
  detectBlock,
  isEmptyResult,
  parse,
  matches,
};
