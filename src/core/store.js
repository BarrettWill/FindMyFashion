// All persistent state lives in chrome.storage.local. Shared by the service
// worker and the popup. Nothing leaves the device.

export const MAX_SEARCHES = 25;
const FEED_LIMIT = 100;
const SEEN_LIMIT = 2000;          // per search
const SEEN_TTL_MS = 30 * 864e5;   // 30 days

const local = () => chrome.storage.local;

async function get(key, fallback) {
  const out = await local().get(key);
  return out[key] ?? fallback;
}
const set = (key, value) => local().set({ [key]: value });

// Searches

export const getSearches = () => get('searches', []);

export async function upsertSearch(search) {
  const searches = await getSearches();
  const i = searches.findIndex((s) => s.id === search.id);
  if (i === -1) {
    if (searches.filter((s) => !s.paused).length >= MAX_SEARCHES && !search.paused) {
      throw new Error('cap');
    }
    searches.push(search);
  } else {
    // Changing what a search looks for re-seeds it, so old matches don't alert.
    const prev = searches[i];
    const changed = ['keywords', 'alsoKeywords', 'exclude', 'maxPrice', 'condition', 'domain', 'site']
      .some((k) => JSON.stringify(prev[k] ?? null) !== JSON.stringify(search[k] ?? null));
    searches[i] = changed ? { ...search, seeded: false, seededOn: {}, checkedOn: {} } : search;
    if (changed) await local().remove(`seen:${search.id}`);
  }
  await set('searches', searches);
  return searches;
}

export async function updateSearch(id, patch) {
  const searches = await getSearches();
  const i = searches.findIndex((s) => s.id === id);
  if (i === -1) return;
  searches[i] = { ...searches[i], ...patch };
  await set('searches', searches);
}

export async function deleteSearch(id) {
  const searches = (await getSearches()).filter((s) => s.id !== id);
  await set('searches', searches);
  await local().remove(`seen:${id}`);
  const feed = (await getFeed()).filter((f) => f.searchId !== id);
  await set('feed', feed);
}

// Seen listing ids, per search. Returns only listings not seen before.

export async function markSeen(searchId, listings) {
  const key = `seen:${searchId}`;
  const now = Date.now();
  const seen = await get(key, {});
  const fresh = [];
  for (const l of listings) {
    if (!seen[l.id]) fresh.push(l);
    seen[l.id] = now;
  }
  const kept = Object.entries(seen)
    .filter(([, t]) => now - t < SEEN_TTL_MS)
    .sort((a, b) => b[1] - a[1])
    .slice(0, SEEN_LIMIT);
  await set(key, Object.fromEntries(kept));
  return fresh;
}

// Feed of matches across every site, newest first.

export const getFeed = () => get('feed', []);

export async function addToFeed(entries) {
  const feed = [...entries, ...(await getFeed())].slice(0, FEED_LIMIT);
  await set('feed', feed);
  const unread = (await get('unread', 0)) + entries.length;
  await set('unread', unread);
  return unread;
}

export const getUnread = () => get('unread', 0);
export const clearUnread = () => set('unread', 0);

// Site health, keyed by site id.

export const getHealth = () => get('health', {});

export async function recordHealth(siteId, ok, message = '') {
  const health = await getHealth();
  const prev = health[siteId] || { failures: 0, lastOkAt: null };
  health[siteId] = ok
    ? { status: 'ok', failures: 0, lastOkAt: Date.now(), message: '' }
    : {
        status: prev.failures + 1 >= 3 ? 'failing' : 'ok',
        failures: prev.failures + 1,
        lastOkAt: prev.lastOkAt,
        message,
      };
  await set('health', health);
}

// Misc

export const getMeta = () => get('meta', { lastTickAt: null });
export async function setMeta(patch) {
  await set('meta', { ...(await getMeta()), ...patch });
}

export function onChanged(callback) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local') callback(changes);
  });
}
