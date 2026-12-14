// Sample data so the popup can be designed in a normal browser tab.
// The photos in mock-photos/ are simple drawings standing in for eBay images;
// two listings keep image: null to show the no-photo bullet.
// Same exports as src/core/store.js. Add ?state=empty, ?state=new or
// ?state=blocked to the URL to see the other screens.

export const MAX_SEARCHES = 25;

const view = new URLSearchParams(location.search).get('state');
const now = Date.now();

let searches = view === 'empty' ? [] : [
  { id: 's1', site: 'all', keywords: 'carhartt detroit jacket', alsoKeywords: ['carhartt j97', 'carhartt blanket lined jacket'], exclude: ['kids', 'replica'], sizes: ['L', 'XL'], maxPrice: 90, condition: 'any', domain: 'any', paused: false, seeded: true, lastCheckedAt: now - 12_000 },
  { id: 's2', site: 'all', keywords: 'le creuset dutch oven 24', alsoKeywords: ['le creuset casserole 24cm'], exclude: ['lid only'], maxPrice: 120, condition: 'used', domain: 'any', paused: false, seeded: true, lastCheckedAt: now - 40_000 },
  { id: 's4', site: 'all', keywords: 'barbour bedale jacket', alsoKeywords: [], exclude: ['kids'], maxPrice: 150, condition: 'any', domain: 'any', paused: false, seeded: true, lastCheckedAt: now - 20_000 },
  { id: 's5', site: 'all', alerts: false, keywords: 'kitchenaid artisan mixer', alsoKeywords: [], exclude: ['attachment'], maxPrice: 200, condition: 'used', domain: 'any', paused: false, seeded: true, lastCheckedAt: now - 25_000 },
  { id: 's6', site: 'all', keywords: 'levis 501 32x32', alsoKeywords: [], exclude: [], maxPrice: 40, condition: 'any', domain: 'any', paused: false, seeded: true, lastCheckedAt: now - 30_000 },
  { id: 's3', site: 'all', keywords: 'nintendo ds lite pink', alsoKeywords: [], exclude: [], maxPrice: null, condition: 'any', domain: 'any', paused: true, seeded: true },
];

let feed = view === 'empty' || view === 'new' ? [] : [
  { id: '1', searchId: 's1', site: 'ebay', title: 'RARE!! Carhartt Detroit Jacket J97 Brown Duck Blanket Lined Size L FAST SHIPPING', priceText: '$74.00', condition: 'Pre-owned', url: 'https://www.ebay.com/', image: 'mock-photos/jacket-brown.svg', keywords: 'carhartt detroit jacket', foundAt: now - 40_000 },
  { id: '10', searchId: 's4', site: 'poshmark', title: 'Barbour Bedale Waxed Jacket Olive Size 40', priceText: '$95', condition: null, url: 'https://poshmark.com/', image: 'mock-photos/jacket-brown.svg', keywords: 'barbour bedale jacket', foundAt: now - 5 * 60_000, status: 'sold', statusAt: now - 5 * 60_000 + 18 * 60_000 },
  { id: '9', searchId: 's1', site: 'vinted', title: 'Vintage Carhartt J140 Hooded Canvas Work Jacket Lined', priceText: '$70.00', condition: 'Satisfactory', url: 'https://www.vinted.com/', image: 'mock-photos/jacket-black.svg', keywords: 'carhartt detroit jacket', foundAt: now - 3 * 60_000 },
  { id: '2', searchId: 's2', site: 'ebay', title: 'Le Creuset Signature Round Dutch Oven 24cm Volcanic Orange', priceText: '$95.00', condition: 'Pre-owned', url: 'https://www.ebay.com/', image: 'mock-photos/pot-orange.svg', keywords: 'le creuset dutch oven 24', foundAt: now - 6 * 60_000 },
  { id: '3', searchId: 's1', site: 'ebay', title: '🔥 Vintage Carhartt Detroit Jacket Made in USA Faded Black Medium | MUST SEE 🔥', priceText: '$88.00', condition: 'Pre-owned', url: 'https://www.ebay.com/', image: 'mock-photos/jacket-black.svg', keywords: 'carhartt detroit jacket', foundAt: now - 52 * 60_000, status: 'sold', statusAt: now - 52 * 60_000 + 18 * 60_000 },
  { id: '4', searchId: 's2', site: 'ebay', title: 'Le Creuset 24 cm cast iron casserole, cherry red, light use', priceText: '$110.00', condition: 'Pre-owned', url: 'https://www.ebay.com/', image: null, keywords: 'le creuset dutch oven 24', foundAt: now - 3 * 3600_000 },
  { id: '6', searchId: 's4', site: 'ebay', title: 'Barbour Bedale Waxed Jacket Olive Size 40 Re-proofed', priceText: '$129.00', condition: 'Pre-owned', url: 'https://www.ebay.com/', image: null, keywords: 'barbour bedale jacket', foundAt: now - 15 * 60_000 },
  { id: '7', searchId: 's5', site: 'ebay', title: 'KitchenAid Artisan Stand Mixer 5qt Empire Red, works perfectly', priceText: '$165.00', condition: 'Pre-owned', url: 'https://www.ebay.com/', image: null, keywords: 'kitchenaid artisan mixer', foundAt: now - 2 * 3600_000, status: 'ended', statusAt: now - 2 * 3600_000 + 18 * 60_000 },
  { id: '8', searchId: 's6', site: 'ebay', title: "Levi's 501 Original Fit Jeans 32x32 Medium Wash", priceText: '$28.00', condition: 'Pre-owned', url: 'https://www.ebay.com/', image: null, keywords: 'levis 501 32x32', foundAt: now - 4 * 3600_000 },
  { id: '5', searchId: 's1', site: 'ebay', title: 'Carhartt J97 Detroit Jacket Moss Green XL', priceText: '$69.99', condition: 'Pre-owned', url: 'https://www.ebay.com/', image: null, keywords: 'carhartt detroit jacket', foundAt: now - 26 * 3600_000 },
];

const health = view === 'blocked'
  ? { ebay: { status: 'failing', failures: 3, lastOkAt: now - 6 * 60_000, message: 'eBay is showing a bot check. Open eBay in a tab, complete the check, then choose Refresh.' } }
  : { ebay: { status: 'ok', failures: 0, lastOkAt: now } };

export const getSearches = async () => structuredClone(searches);
export const getFeed = async () => structuredClone(feed);
let pins = view === 'empty' || view === 'new' ? [] : [
  { ...feed.find((f) => f.id === '3'), pinnedAt: now - 30 * 60_000 },
  { id: '0', searchId: 's1', site: 'ebay', title: 'Carhartt Detroit Jacket J97 Brown Blanket Lined XL', priceText: '$82.00', condition: 'Pre-owned', url: 'https://www.ebay.com/', image: 'mock-photos/jacket-brown.svg', keywords: 'carhartt detroit jacket', foundAt: now - 2 * 864e5, pinnedAt: now - 864e5 },
];
export const getPins = async () => structuredClone(pins);
export async function togglePin(listing) {
  const key = `${listing.site}:${listing.id}`;
  pins = pins.some((p) => `${p.site}:${p.id}` === key)
    ? pins.filter((p) => `${p.site}:${p.id}` !== key)
    : [{ ...listing, pinnedAt: Date.now() }, ...pins];
}
export const getHealth = async () => structuredClone(health);
export const getMeta = async () => ({ lastTickAt: view === 'empty' ? null : now - 12_000 });
export const getUnread = async () => 0;
export const clearUnread = async () => {};
export const onChanged = () => {};
const settings = {};
export const getSetting = async (key, fallback) => settings[key] ?? fallback;
export const setSetting = async (key, value) => { settings[key] = value; };
let notificationsOn = true;
export const getNotificationsOn = async () => notificationsOn;
export const setNotificationsOn = async (on) => { notificationsOn = on; };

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
