// Sample data so the popup can be designed in a normal browser tab.
// Same exports as src/core/store.js. Add ?state=empty, ?state=new or
// ?state=blocked to the URL to see the other screens.

export const MAX_SEARCHES = 25;

const view = new URLSearchParams(location.search).get('state');
const now = Date.now();

let searches = view === 'empty' ? [] : [
  { id: 's1', site: 'ebay', keywords: 'nike dunk low panda 10', maxPrice: 60, condition: 'used', domain: 'ebay.com', paused: false, seeded: true, lastCheckedAt: now - 12_000 },
  { id: 's2', site: 'ebay', keywords: 'carhartt detroit jacket', maxPrice: 80, condition: 'any', domain: 'ebay.co.uk', paused: false, seeded: true, lastCheckedAt: now - 40_000 },
  { id: 's3', site: 'ebay', keywords: 'pokemon base set charizard', maxPrice: null, condition: 'any', domain: 'ebay.com', paused: true, seeded: true },
];

let feed = view === 'empty' || view === 'new' ? [] : [
  { id: '1', site: 'ebay', title: 'Nike Dunk Low Retro White Black Panda Mens Size 10 DD1391-100', priceText: '$48.00', condition: 'Pre-owned', url: 'https://www.ebay.com/', image: null, keywords: 'nike dunk low panda 10', foundAt: now - 14_000 },
  { id: '2', site: 'ebay', title: 'Carhartt Detroit Jacket Brown Duck Blanket Lined Size L J97', priceText: '£64.99', condition: 'Pre-owned', url: 'https://www.ebay.co.uk/', image: null, keywords: 'carhartt detroit jacket', foundAt: now - 95_000 },
  { id: '3', site: 'ebay', title: 'Nike Dunk Low Panda size 10, worn twice, original box', priceText: '$55.00', condition: 'Pre-owned', url: 'https://www.ebay.com/', image: null, keywords: 'nike dunk low panda 10', foundAt: now - 7 * 60_000 },
  { id: '4', site: 'ebay', title: 'Vintage Carhartt Detroit Jacket Made in USA Faded Black Medium', priceText: '£72.00', condition: 'Pre-owned', url: 'https://www.ebay.co.uk/', image: null, keywords: 'carhartt detroit jacket', foundAt: now - 52 * 60_000 },
  { id: '5', site: 'ebay', title: 'Nike Dunk Low Black White 10 Panda', priceText: '$41.50', condition: 'Pre-owned', url: 'https://www.ebay.com/', image: null, keywords: 'nike dunk low panda 10', foundAt: now - 5 * 3600_000 },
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
