// Sample data so the popup can be designed in a normal browser tab.
// The photos in mock-photos/ are simple drawings standing in for eBay images;
// two listings keep image: null to show the no-photo bullet.
// Same exports as src/core/store.js. Add ?state=empty, ?state=new or
// ?state=blocked to the URL to see the other screens.

export const MAX_SEARCHES = 25;

const view = new URLSearchParams(location.search).get('state');
const now = Date.now();

let searches = view === 'empty' ? [] : [
  { id: 's1', site: 'ebay', keywords: 'carhartt detroit jacket', alsoKeywords: ['carhartt j97', 'carhartt blanket lined jacket'], exclude: ['kids', 'replica'], maxPrice: 90, condition: 'any', domain: 'ebay.com', paused: false, seeded: true, lastCheckedAt: now - 12_000 },
  { id: 's2', site: 'ebay', keywords: 'le creuset dutch oven 24', alsoKeywords: ['le creuset casserole 24cm'], exclude: ['lid only'], maxPrice: 120, condition: 'used', domain: 'ebay.com', paused: false, seeded: true, lastCheckedAt: now - 40_000 },
  { id: 's3', site: 'ebay', keywords: 'nintendo ds lite pink', alsoKeywords: [], exclude: [], maxPrice: null, condition: 'any', domain: 'ebay.com', paused: true, seeded: true },
];

let feed = view === 'empty' || view === 'new' ? [] : [
  { id: '1', searchId: 's1', site: 'ebay', title: 'Carhartt Detroit Jacket J97 Brown Duck Blanket Lined Size L', priceText: '$74.00', condition: 'Pre-owned', url: 'https://www.ebay.com/', image: 'mock-photos/jacket-brown.svg', keywords: 'carhartt detroit jacket', foundAt: now - 40_000 },
  { id: '2', searchId: 's2', site: 'ebay', title: 'Le Creuset Signature Round Dutch Oven 24cm Volcanic Orange', priceText: '$95.00', condition: 'Pre-owned', url: 'https://www.ebay.com/', image: 'mock-photos/pot-orange.svg', keywords: 'le creuset dutch oven 24', foundAt: now - 6 * 60_000 },
  { id: '3', searchId: 's1', site: 'ebay', title: 'Vintage Carhartt Detroit Jacket Made in USA Faded Black Medium', priceText: '$88.00', condition: 'Pre-owned', url: 'https://www.ebay.com/', image: 'mock-photos/jacket-black.svg', keywords: 'carhartt detroit jacket', foundAt: now - 52 * 60_000 },
  { id: '4', searchId: 's2', site: 'ebay', title: 'Le Creuset 24 cm cast iron casserole, cherry red, light use', priceText: '$110.00', condition: 'Pre-owned', url: 'https://www.ebay.com/', image: null, keywords: 'le creuset dutch oven 24', foundAt: now - 3 * 3600_000 },
  { id: '5', searchId: 's1', site: 'ebay', title: 'Carhartt J97 Detroit Jacket Moss Green XL', priceText: '$69.99', condition: 'Pre-owned', url: 'https://www.ebay.com/', image: null, keywords: 'carhartt detroit jacket', foundAt: now - 26 * 3600_000 },
];

const health = view === 'blocked'
  ? { ebay: { status: 'failing', failures: 3, lastOkAt: now - 6 * 60_000, message: 'eBay is showing a bot check. Open eBay in a tab, complete the check, then choose Check now.' } }
  : { ebay: { status: 'ok', failures: 0, lastOkAt: now } };

export const getSearches = async () => structuredClone(searches);
export const getFeed = async () => structuredClone(feed);
export const getHealth = async () => structuredClone(health);
export const getMeta = async () => ({ lastTickAt: view === 'empty' ? null : now - 12_000 });
export const getUnread = async () => 0;
export const clearUnread = async () => {};
export const onChanged = () => {};

export async function upsertSearch(search) {
  const i = searches.findIndex((s) => s.id === search.id);
  if (i === -1) {
    if (searches.filter((s) => !s.paused).length >= MAX_SEARCHES) throw new Error('cap');
    searches.push(search);
  } else searches[i] = search;
}
export async function updateSearch(id, patch) {
  searches = searches.map((s) => (s.id === id ? { ...s, ...patch } : s));
}
export async function deleteSearch(id) {
  searches = searches.filter((s) => s.id !== id);
  feed = feed.filter((f) => f.searchId !== id);
}
