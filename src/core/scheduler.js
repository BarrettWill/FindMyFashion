// Decides which searches are due and polls them, politely: sites run in
// parallel, but requests to one site are spaced out with jitter.

import { getSite } from '../sites/registry.js';
import * as store from './store.js';
import { parseListings } from './parser-bridge.js';
import { notify, setBadge } from './notifier.js';

const MIN_INTERVAL_MS = 60_000;   // each search at most once a minute
const SITE_GAP_MS = 4_000;        // gap between requests to the same site
const MAX_PER_SITE_PER_TICK = 6;  // keeps one tick well under the worker's lifetime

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
    const bySite = groupBy(active, (s) => s.site);

    await Promise.all(Object.entries(bySite).map(async ([siteId, searches]) => {
      // Each other name is its own request, so it counts toward the spacing.
      const requests = searches.reduce((n, s) => n + phrasings(s).length, 0);
      const interval = Math.max(MIN_INTERVAL_MS, requests * SITE_GAP_MS);
      const due = searches
        .filter((s) => force || !s.lastCheckedAt || now - s.lastCheckedAt >= interval)
        .sort((a, b) => (a.lastCheckedAt || 0) - (b.lastCheckedAt || 0))
        .slice(0, MAX_PER_SITE_PER_TICK);
      for (const [i, search] of due.entries()) {
        if (i > 0) await sleep(SITE_GAP_MS + jitter());
        await pollOne(siteId, search);
      }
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
  const res = await fetch(url, { credentials: 'include', headers: { Accept: 'text/html' } });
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

    if (!search.seeded) {
      // First run: everything already listed counts as seen, no alerts.
      await store.updateSearch(search.id, { seeded: true });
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

  await store.updateSearch(search.id, { lastCheckedAt: Date.now(), lastError: error });
}

function groupBy(items, key) {
  return items.reduce((acc, item) => {
    (acc[key(item)] ||= []).push(item);
    return acc;
  }, {});
}
