// State lives in two places, shared by the background and the popup:
// - chrome.storage.sync: what each search looks for (keywords, price, paused
//   and so on). The browser copies it to every computer signed in to the same
//   Firefox or Google account. One key per search ("search:<id>") keeps each
//   well under sync's 8 KB per-item limit.
// - chrome.storage.local: everything about checking on this computer (seeded,
//   last check, errors, seen ids, the feed). Each computer checks on its own.
// Nothing is sent anywhere else.

// The free extension watches up to 5 searches at once (the paid desktop
// app, 25). Searches already running above this keep running; new ones
// can't be added or resumed until fewer than 5 are.
export const MAX_SEARCHES = 5;
const FEED_LIMIT = 100;
const SEEN_LIMIT = 2000;          // per search
const SEEN_TTL_MS = 30 * 864e5;   // 30 days

const local = () => chrome.storage.local;

async function get(key, fallback) {
  const out = await local().get(key);
  return out[key] ?? fallback;
}
const set = (key, value) => local().set({ [key]: value });

// Sync storage, falling back to local if the browser refuses it (for
// example Firefox with sync turned off in an unusual way).
let syncOk = null;
async function synced() {
  if (syncOk === null) {
    try { await chrome.storage.sync.get('probe'); syncOk = true; } catch { syncOk = false; }
  }
  return syncOk ? chrome.storage.sync : local();
}

// Searches

const DEF_PREFIX = 'search:';
const STATE_PREFIX = 'searchState:';
const STATE_KEYS = ['seeded', 'seededOn', 'checkedOn', 'lastCheckedAt', 'lastError'];
const CRITERIA_KEYS = ['keywords', 'alsoKeywords', 'exclude', 'maxPrice', 'condition', 'domain', 'site'];

// Sizes count only when set, so searches saved before the size filter keep
// their checking state.
const criteriaOf = (def) => JSON.stringify([...CRITERIA_KEYS.map((k) => def[k] ?? null), ...(def.sizes?.length ? [def.sizes] : [])]);

function splitSearch(search) {
  const def = {};
  const state = {};
  for (const [k, v] of Object.entries(search)) (STATE_KEYS.includes(k) ? state : def)[k] = v;
  return { def, state };
}

// One-time move of searches saved before sync existed.
let migrated = null;
function migrate() {
  migrated ??= (async () => {
    const old = await get('searches', null);
    if (!old) return;
    const area = await synced();
    const defs = {};
    const states = {};
    for (const s of old) {
      const { def, state } = splitSearch(s);
      defs[DEF_PREFIX + s.id] = def;
      states[STATE_PREFIX + s.id] = { ...state, criteria: criteriaOf(def) };
    }
    await area.set(defs);
    await local().set(states);
    await local().remove('searches');
  })();
  return migrated;
}

async function getDefs() {
  await migrate();
  const all = await (await synced()).get(null);
  return Object.entries(all)
    .filter(([k]) => k.startsWith(DEF_PREFIX))
    .map(([, v]) => v)
    .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0) || String(a.id).localeCompare(String(b.id)));
}

// This computer's checking state for a search. If the search's criteria
// changed (here or on another computer), the old state no longer applies and
// the search starts again from scratch, so old matches don't alert.
async function getState(def) {
  const state = await get(STATE_PREFIX + def.id, null);
  return state && state.criteria === criteriaOf(def) ? state : {};
}

export async function getSearches() {
  const defs = await getDefs();
  const states = await local().get(defs.map((d) => STATE_PREFIX + d.id));
  return defs.map((def) => {
    const state = states[STATE_PREFIX + def.id];
    if (!state || state.criteria !== criteriaOf(def)) return { ...def, seeded: false, seededOn: {}, checkedOn: {} };
    const { criteria: _c, ...rest } = state;
    return { ...def, ...rest };
  });
}

export async function upsertSearch(search) {
  const defs = await getDefs();
  const prev = defs.find((d) => d.id === search.id);
  if (!prev && !search.paused && defs.filter((d) => !d.paused).length >= MAX_SEARCHES) {
    throw new Error('cap');
  }
  const { def } = splitSearch(search);
  await (await synced()).set({ [DEF_PREFIX + def.id]: def });
  if (prev && criteriaOf(prev) !== criteriaOf(def)) await local().remove(`seen:${def.id}`);
  return getSearches();
}

export async function updateSearch(id, patch) {
  const area = await synced();
  const key = DEF_PREFIX + id;
  const def = (await area.get(key))[key];
  if (!def) return;
  const { def: defPatch, state: statePatch } = splitSearch(patch);
  const next = { ...def, ...defPatch };
  if (Object.keys(defPatch).length) await area.set({ [key]: next });
  if (Object.keys(statePatch).length) {
    const state = await getState(next);
    await set(STATE_PREFIX + id, { ...state, ...statePatch, criteria: criteriaOf(next) });
  }
}

export async function deleteSearch(id) {
  await (await synced()).remove(DEF_PREFIX + id);
  await forgetSearch(id);
}

// Drops this computer's data for a search: its state, seen ids and feed rows.
export async function forgetSearch(id) {
  await local().remove([STATE_PREFIX + id, `seen:${id}`]);
  await changeFeed((feed) => feed.filter((f) => f.searchId !== id));
}

// Settings that follow the user between computers, such as the theme.
export async function getSetting(key, fallback) {
  const out = await (await synced()).get(`setting:${key}`);
  return out[`setting:${key}`] ?? fallback;
}
export const setSetting = async (key, value) => (await synced()).set({ [`setting:${key}`]: value });

// Desktop notifications on or off, for this computer only.
export const getNotificationsOn = async () => (await get('notifications', true)) !== false;
export const setNotificationsOn = (on) => set('notifications', on);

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

// Checks for new listings and for sold ones run side by side, so changes to
// the feed are made one at a time: neither overwrites the other's.
// Pins are changed the same way.
let listQueue = Promise.resolve();
function changeList(key, change) {
  const run = listQueue.then(async () => {
    await set(key, await change(await get(key, [])));
  });
  listQueue = run.catch(() => {});
  return run;
}
const changeFeed = (change) => changeList('feed', change);

export async function addToFeed(entries) {
  await changeFeed((feed) => [...entries, ...feed].slice(0, FEED_LIMIT));
  const unread = (await get('unread', 0)) + entries.length;
  await set('unread', unread);
  return unread;
}

// Records what a recheck found for a listing, on every feed row showing it
// (the same listing can match more than one search).
// Pinned copies are updated too.
export async function updateFeedListing(site, id, patch) {
  const apply = (list) => list.map((f) => (f.site === site && f.id === id ? { ...f, ...patch } : f));
  await changeFeed(apply);
  await changeList('pins', apply);
}

// Pinned listings, newest pin first. They're copies, kept apart from the
// feed, so they stay after the feed's 100-listing limit drops them or their
// search is deleted.
const PIN_LIMIT = 200;
export const getPins = () => get('pins', []);
export const pinKey = (l) => `${l.site}:${l.id}`;

// Pins the listing, or unpins it if it's already pinned.
export function togglePin(listing) {
  return changeList('pins', (pins) => {
    const key = pinKey(listing);
    if (pins.some((p) => pinKey(p) === key)) return pins.filter((p) => pinKey(p) !== key);
    return [{ ...listing, pinnedAt: Date.now() }, ...pins].slice(0, PIN_LIMIT);
  });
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
    if (area === 'local' || area === 'sync') callback(changes, area);
  });
}

// Calls back with the ids of searches added, changed or deleted on another
// computer (or here), as the browser syncs them.
export function onSearchesSynced(callback) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    const changed = Object.entries(changes)
      .filter(([k]) => k.startsWith(DEF_PREFIX))
      .map(([k, c]) => ({ id: k.slice(DEF_PREFIX.length), deleted: c.newValue === undefined }));
    if (changed.length) callback(changed);
  });
}
