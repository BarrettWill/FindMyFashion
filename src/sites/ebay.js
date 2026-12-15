import { titleMentionsSize } from '../core/sizes.js';

// eBay adapter: reads the public search results page sorted by "Newly listed".
// No API key needed, and it runs on the user's own browser session.
// A Browse API variant can replace buildSearchUrl/parse later without
// touching anything outside this file.

const DOMAINS = {
  'ebay.com': 'USD',
  'ebay.co.uk': 'GBP',
  'ebay.de': 'EUR',
  'ebay.fr': 'EUR',
  'ebay.it': 'EUR',
  'ebay.es': 'EUR',
  'ebay.ca': 'CAD',
  'ebay.com.au': 'AUD',
};

// "Anywhere" searches the eBay site for the user's own country (from the
// browser's language, so prices come in their currency) with item location
// set to worldwide. Picking a specific site keeps eBay's default for it,
// which mostly shows sellers in that country.
const LANGUAGE_DOMAINS = {
  'en-GB': 'ebay.co.uk', 'en-IE': 'ebay.co.uk', 'en-CA': 'ebay.ca', 'fr-CA': 'ebay.ca',
  'en-AU': 'ebay.com.au', 'en-NZ': 'ebay.com.au',
  de: 'ebay.de', fr: 'ebay.fr', it: 'ebay.it', es: 'ebay.es',
};

export function resolveDomain(domain) {
  if (DOMAINS[domain]) return domain;
  const lang = globalThis.navigator?.language || 'en-US';
  return LANGUAGE_DOMAINS[lang] || LANGUAGE_DOMAINS[lang.split('-')[0]] || 'ebay.com';
}

// eBay's LH_ItemCondition codes.
const CONDITION_CODES = { new: '1000', used: '3000' };

// eBay drops results containing a word prefixed with "-". Multi-word
// phrases are quoted. The scheduler also filters titles afterwards, so this
// only saves eBay from sending listings we'd throw away.
function excludeTerms(exclude = []) {
  return exclude.map((w) => (/\s/.test(w) ? `-"${w}"` : `-${w}`)).join(' ');
}

function buildSearchUrl(search, keywords = search.keywords) {
  const domain = resolveDomain(search.domain);
  const url = new URL(`https://www.${domain}/sch/i.html`);
  url.searchParams.set('_nkw', [keywords, excludeTerms(search.exclude)].filter(Boolean).join(' '));
  url.searchParams.set('_sop', '10'); // newly listed first
  url.searchParams.set('_ipg', '60');
  url.searchParams.set('rt', 'nc');
  if (!DOMAINS[search.domain]) url.searchParams.set('LH_PrefLoc', '2'); // item location: worldwide
  if (search.maxPrice != null) url.searchParams.set('_udhi', String(search.maxPrice));
  const cond = CONDITION_CODES[search.condition];
  if (cond) url.searchParams.set('LH_ItemCondition', cond);
  return url.toString();
}

function detectBlock(html) {
  if (/Pardon Our Interruption|splashui\/challenge|captcha/i.test(html)) {
    return 'eBay is showing a bot check. Open eBay in a tab, complete the check, then choose Refresh.';
  }
  if (/signin\.ebay\.[a-z.]+\/ws\/eBayISAPI\.dll\?SignIn/i.test(html) && !/\/itm\//.test(html)) {
    return 'eBay asked for a sign-in. Sign in to eBay in a tab, then choose Refresh.';
  }
  return null;
}

// Whether a listing in the feed is still for sale, from its own page.
// 'sold', 'ended' (taken down without selling), 'available', or null when
// the page doesn't say (a bot check, a layout eBay hasn't used before).
// "In stock" is trusted before the ended wording: every live listing page
// also carries the text of eBay's "We looked everywhere!" missing-page
// banner, hidden in its scripts.
function listingStatus(html, httpStatus) {
  if (httpStatus === 404 || httpStatus === 410) return 'ended';
  if (detectBlock(html)) return null;
  if (/This (?:listing|item) (?:was )?sold on|This item is out of stock/i.test(html)) return 'sold';
  if (/"availability"\s*:\s*"https?:\/\/schema\.org\/InStock"|id="binBtn_btn/i.test(html)) return 'available';
  if (/This listing (?:was ended|has ended|ended)\b|is no longer available|We looked everywhere/i.test(html)) return 'ended';
  if (/>\s*(?:Buy It Now|Place bid)\s*</i.test(html)) return 'available';
  return null;
}

function isEmptyResult(html) {
  return /No exact matches found|0 results found|class="srp-save-null-search/i.test(html);
}

// "1,234.56", "1.234,56", "£12.50", "EUR 8,00" -> number
export function parsePrice(text) {
  if (!text) return null;
  const m = text.replace(/\s/g, '').match(/\d[\d.,]*/);
  if (!m) return null;
  let n = m[0];
  const lastComma = n.lastIndexOf(',');
  const lastDot = n.lastIndexOf('.');
  if (lastComma > lastDot && n.length - lastComma === 3) {
    n = n.replace(/\./g, '').replace(',', '.'); // decimal comma
  } else {
    n = n.replace(/,/g, '');
  }
  const value = Number.parseFloat(n);
  return Number.isFinite(value) ? value : null;
}

function cleanTitle(text) {
  return (text || '')
    .replace(/^\s*New Listing\s*/i, '')
    .replace(/Opens in a new window or tab/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function textOf(root, selectors) {
  const el = root.querySelector(selectors);
  return el ? el.textContent.trim() : '';
}

// eBay has shipped two result layouts (.s-item and .s-card). Rather than
// depend on either, start from every link to an item page and read the
// nearest result container around it.
function parse(doc, search) {
  const domain = resolveDomain(search.domain);
  const currency = DOMAINS[domain];
  const byId = new Map();

  for (const a of doc.querySelectorAll('a[href*="/itm/"]')) {
    const match = a.getAttribute('href').match(/\/itm\/(?:[^/?#]+\/)?(\d{9,})/);
    if (!match) continue;
    const id = match[1];
    if (byId.has(id)) continue;

    const box = a.closest('li') || a.parentElement;
    if (!box) continue;

    const title = cleanTitle(
      textOf(box, '.s-item__title, .s-card__title, [role="heading"], h3') || a.textContent,
    );
    // eBay injects a placeholder "Shop on eBay" result at the top.
    if (!title || /^Shop on eBay$/i.test(title)) continue;

    const priceText = textOf(box, '.s-item__price, .s-card__price, [class*="price"]');
    const img = box.querySelector('img');
    const image = img ? img.getAttribute('src') || img.getAttribute('data-src') : null;
    const condition = textOf(box, '.SECONDARY_INFO, .s-card__subtitle') || null;

    byId.set(id, {
      id,
      site: 'ebay',
      title,
      price: parsePrice(priceText),
      priceText: priceText || '',
      currency,
      image: image && image.startsWith('http') ? image : null,
      url: `https://www.${domain}/itm/${id}`,
      condition,
    });
  }
  return [...byId.values()];
}

function matches(listing, search) {
  if (search.maxPrice != null && listing.price != null && listing.price > search.maxPrice) {
    return false;
  }
  // eBay's results only show the title, so sizes are looked for there.
  return titleMentionsSize(listing.title, search.sizes);
}

export const ebay = {
  id: 'ebay',
  name: 'eBay',
  domains: DOMAINS,
  resolveDomain,
  buildSearchUrl,
  detectBlock,
  isEmptyResult,
  parse,
  matches,
  listingStatus,
};
