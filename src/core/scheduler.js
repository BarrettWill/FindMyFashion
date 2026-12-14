// Decides which searches are due and polls them, politely: sites run in
// parallel, but requests to one site are spaced out with jitter.

import { SITES, getSite, sitesFor } from '../sites/registry.js';
import * as store from './store.js';
import { parseListings } from './parser-bridge.js';
import { notify, setBadge } from './notifier.js';

const MIN_INTERVAL_MS = 60_000;   // each search at most once a minute
const SITE_GAP_MS = 4_000;        // gap between requests to the same site
const MAX_PER_SITE_PER_TICK = 6;  // keeps one tick well under the worker's lifetime

// Listings in the feed are rechecked so they can be marked Sold: each one
// every 15 minutes for its first 3 days, one listing per site per tick.
const RECHECK_EVERY_MS = 15 * 60_000;
const RECHECK_FOR_MS = 3 * 864e5;
const RECHECK_PINNED_FOR_MS = 14 * 864e5; // pinned listings: two weeks

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const jitter = () => Math.floor(Math.random() * 1500);

let running = false;

export async function pollDue({ force = false } = {}) {
  if (running) return;
  running = true;
  try {
    const now = Date.now();
    const active = (await store.getSearches()).filter((s) => !s.paused);
    // More searches on a site means each one is checked a little less often.
    // An "all sites" search joins the queue of every site.
    const bySite = {};
    for (const s of active) for (const siteId of sitesFor(s)) (bySite[siteId] ||= []).push(s);

    // Every site, even one with no active searches, so listings already in
    // the feed keep being rechecked for Sold.
    await Promise.all(Object.keys(SITES).map(async (siteId) => {
      const searches = bySite[siteId] ?? [];
      // Each other name is its own request, so it counts toward the spacing.
      const requests = searches.reduce((n, s) => n + phrasings(s).length, 0);
      const interval = Math.max(MIN_INTERVAL_MS, requests * SITE_GAP_MS);
      const last = (s) => s.checkedOn?.[siteId] ?? (s.site === siteId ? s.lastCheckedAt : 0) ?? 0;
      const due = searches
        .filter((s) => force || !last(s) || now - last(s) >= interval)
        .sort((a, b) => last(a) - last(b))
        .slice(0, MAX_PER_SITE_PER_TICK);
      for (const [i, search] of due.entries()) {
        if (i > 0) await sleep(SITE_GAP_MS + jitter());
        await pollOne(siteId, search);
      }
      await recheckOne(siteId, now, due.length > 0);
    }));

    await store.setMeta({ lastTickAt: Date.now() });
  } finally {
    running = false;
  }
}

// The main keywords plus any other names, each searched separately.
const phrasings = (search) => [search.keywords, ...(search.alsoKeywords ?? [])];

// Drops listings whose title mentions an excluded word or phrase.
function excluded(listing, search) {
  if (!search.exclude?.length) return false;
  const title = ` ${listing.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
  return search.exclude.some((w) => title.includes(` ${w.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `));
}

async function fetchListings(site, siteId, search, keywords) {
  const url = site.buildSearchUrl(search, keywords);
  // Some sites are checked without the user's cookies, so checks aren't tied
  // to their account there (see sendCookies in registry.js).
  const credentials = site.sendCookies === false ? 'omit' : 'include';
  const res = await fetch(url, { credentials, headers: { Accept: 'text/html' } });
  if (!res.ok) throw new Error(`${site.name} returned an error (${res.status}).`);
  const html = await res.text();

  const blocked = site.detectBlock(html);
  if (blocked) throw new Error(blocked);

  const parsed = await parseListings(siteId, html, search);
  if (!parsed.length && !site.isEmptyResult(html)) {
    throw new Error(`Couldn't read ${site.name}'s results page. Its layout may have changed.`);
  }
  return parsed;
}

// Rechecks the feed listing from this site that has waited longest, and
// marks it Sold (or Ended) when its page says so. Failures are ignored: the
// listing is simply tried again later, and site health isn't affected.
async function recheckOne(siteId, now, afterSearch) {
  const site = getSite(siteId);
  if (!site.listingStatus) return;
  const lastLook = (f) => f.statusCheckedAt ?? f.foundAt;
  const pins = await store.getPins();
  const pinned = new Set(pins.map(store.pinKey));
  const [item] = [...pins, ...(await store.getFeed())]
    .filter((f) => f.site === siteId && !f.status && now - lastLook(f) >= RECHECK_EVERY_MS
      && now - f.foundAt < (pinned.has(store.pinKey(f)) ? RECHECK_PINNED_FOR_MS : RECHECK_FOR_MS))
    .sort((a, b) => lastLook(a) - lastLook(b));
  if (!item) return;

  if (afterSearch) await sleep(SITE_GAP_MS + jitter());
  let status = null;
  try {
    const credentials = site.sendCookies === false ? 'omit' : 'include';
    const res = await fetch(item.url, { credentials, headers: { Accept: 'text/html' } });
    const html = res.ok ? await res.text() : '';
    status = res.ok || res.status === 404 || res.status === 410 ? site.listingStatus(html, res.status) : null;
  } catch {
    status = null;
  }
  const checkedAt = Date.now();
  await store.updateFeedListing(siteId, item.id, status === 'sold' || status === 'ended'
    ? { status, statusAt: checkedAt, statusCheckedAt: checkedAt }
    : { statusCheckedAt: checkedAt });
}

async function pollOne(siteId, search) {
  const site = getSite(siteId);
  const url = site.buildSearchUrl(search);
  let error = '';

  try {
    // One request per name, spaced like any other requests to the site.
    // The same listing found under two names is kept once.
    const byId = new Map();
    for (const [i, keywords] of phrasings(search).entries()) {
      if (i > 0) await sleep(SITE_GAP_MS + jitter());
      for (const l of await fetchListings(site, siteId, search, keywords)) {
        if (!byId.has(l.id)) byId.set(l.id, l);
      }
    }
    const listings = [...byId.values()]
      .filter((l) => site.matches(l, search) && !excluded(l, search));

    const fresh = await store.markSeen(search.id, listings);

    const seeded = search.seededOn?.[siteId] ?? (search.site === siteId && search.seeded);
    if (!seeded) {
      // First run on this site: everything already listed counts as seen, no alerts.
      const fresh = (await store.getSearches()).find((s) => s.id === search.id) ?? search;
      await store.updateSearch(search.id, { seeded: true, seededOn: { ...fresh.seededOn, [siteId]: true } });
    } else if (fresh.length) {
      const foundAt = Date.now();
      const unread = await store.addToFeed(fresh.map((l) => ({
        ...l,
        searchId: search.id,
        keywords: search.keywords,
        foundAt,
      })));
      await notify(search, site.name, fresh, url);
      await setBadge(unread);
    }
    await store.recordHealth(siteId, true);
  } catch (err) {
    error = String(err?.message || err);
    await store.recordHealth(siteId, false, error);
  }

  const latest = (await store.getSearches()).find((s) => s.id === search.id) ?? search;
  const checkedAt = Date.now();
  await store.updateSearch(search.id, {
    lastCheckedAt: checkedAt,
    checkedOn: { ...latest.checkedOn, [siteId]: checkedAt },
    lastError: error,
  });
}
