import { SITES, ALL_SITES } from '../src/sites/registry.js';
import { startDots } from './dots.js';
import { tidyTitle } from '../src/core/titles.js';
import { APP_NAME } from '../src/brand.js';

document.title = APP_NAME;
document.getElementById('app-name').textContent = APP_NAME;

// Theme: white unless the user switched to black. Applied at once from
// localStorage (no flash), then from synced settings once those load.
const THEME_KEY = 'fmf-theme';
let api = null; // set once storage loads, below
function applyTheme(dark) {
  if (dark) document.documentElement.dataset.theme = 'dark';
  else delete document.documentElement.dataset.theme;
  document.getElementById('theme-toggle').setAttribute('aria-checked', String(dark));
}
applyTheme(localStorage.getItem(THEME_KEY) === 'dark');

const dotsBg = startDots(document.getElementById('dots'));

document.getElementById('theme-toggle').addEventListener('click', () => {
  const dark = document.documentElement.dataset.theme !== 'dark';
  applyTheme(dark);
  localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
  dotsBg.refresh();
  api?.setSetting('theme', dark ? 'dark' : 'light');
});

// Inside the extension the popup reads real storage. Opened as a plain web
// page (for design work) it falls back to sample data.
const isExtension = Boolean(globalThis.chrome?.storage?.local);
api = isExtension
  ? await import('../src/core/store.js')
  : await import('./mock.js');

// A theme chosen on another computer wins over this one's last choice.
api.getSetting('theme', null).then((theme) => {
  if (!theme) return;
  localStorage.setItem(THEME_KEY, theme);
  if ((theme === 'dark') !== (document.documentElement.dataset.theme === 'dark')) {
    applyTheme(theme === 'dark');
    dotsBg.refresh();
  }
});

if (!isExtension) {
  // Label the framed preview with the popup's real rendered size.
  document.documentElement.classList.add('preview');
  const label = () => {
    const { width, height } = document.body.getBoundingClientRect();
    document.body.dataset.size = `Actual popup size: ${Math.round(width)} × ${Math.round(height)} px`;
  };
  label();
  new ResizeObserver(label).observe(document.body);
}

const send = (type) => (isExtension
  ? chrome.runtime.sendMessage({ target: 'background', type }).catch(() => {})
  : Promise.resolve());

const $ = (id) => document.getElementById(id);
const CURRENCY = { USD: '$', GBP: '£', EUR: '€', CAD: 'CA$', AUD: 'AU$' };

let state = { searches: [], feed: [], pins: [], health: {}, meta: {} };
let editingId = null;
let feedFilter = null; // a search id, PINNED, or null for all
const PINNED = 'pinned';
const MAX_ALSO = 3;

// Helpers

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k in node && typeof v !== 'string') node[k] = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

function ageParts(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 60) return [s, 's'];
  if (s < 3600) return [Math.floor(s / 60), 'm'];
  if (s < 86400) return [Math.floor(s / 3600), 'h'];
  return [Math.floor(s / 86400), 'd'];
}
const ageText = (ms) => ageParts(ms).join('');

// Friendly age for listings: "Just now", "5 min ago", "2 hr ago", "3 days ago".
function foundText(ms) {
  const [n, unit] = ageParts(ms);
  if (unit === 's') return 'Just now';
  if (unit === 'm') return `${n} min ago`;
  if (unit === 'h') return `${n} hr ago`;
  return `${n} day${n === 1 ? '' : 's'} ago`;
}

// "a, b,, c " -> ["a", "b", "c"]
const splitList = (text) => text.split(',').map((t) => t.trim().replace(/\s+/g, ' ')).filter(Boolean);

function freshness(ms) {
  if (ms < 120_000) return 'hot';
  if (ms < 1_800_000) return 'warm';
  return 'cold';
}

// "eBay, Vinted and Poshmark": every site checked, for the popup's wording.
const siteNames = Object.values(SITES).map((s) => s.name);
const siteList = siteNames.length < 2 ? siteNames.join('') : `${siteNames.slice(0, -1).join(', ')} and ${siteNames.at(-1)}`;

const siteName = (id) => (id === ALL_SITES ? 'All sites' : SITES[id]?.name ?? id);
const activeSearches = () => state.searches.filter((s) => !s.paused);

function openUrl(url) {
  if (isExtension) chrome.tabs.create({ url });
  else window.open(url, '_blank', 'noopener');
}

// Status line

function renderStatus() {
  const n = activeSearches().length;
  const last = state.meta.lastTickAt;
  let text;
  if (!state.searches.length) text = 'No searches yet.';
  else if (!n) text = 'All searches paused.';
  else {
    text = `Watching ${n} search${n === 1 ? '' : 'es'}.`;
    if (last) text += ` Checked ${ageText(Date.now() - last)} ago.`;
  }
  $('status').textContent = text;
  $('feed-count').textContent = state.feed.length ? String(state.feed.length) : '';
  $('pinned-count').textContent = state.pins.length ? String(state.pins.length) : '';
  $('search-count').textContent = state.searches.length ? String(state.searches.length) : '';
}

// Health

function renderHealth() {
  const box = $('health');
  box.replaceChildren();
  for (const [siteId, h] of Object.entries(state.health)) {
    if (h.status !== 'failing') continue;
    box.append(el('div', { class: 'health', role: 'alert' },
      el('strong', {}, `${siteName(siteId)} stopped responding`),
      el('p', {}, h.message),
      h.lastOkAt ? el('p', {}, `Last good check ${ageText(Date.now() - h.lastOkAt)} ago.`) : null,
      el('button', { class: 'btn-link', type: 'button', onclick: checkNow }, 'Refresh'),
    ));
  }
}

// Site access. Firefox can leave host permissions ungranted after install,
// and without them every check fails. Ask once, from a click.

const siteOrigins = isExtension ? chrome.runtime.getManifest().host_permissions : [];

async function hasSiteAccess() {
  if (!isExtension) return new URLSearchParams(location.search).get('state') !== 'noaccess';
  return chrome.permissions.contains({ origins: siteOrigins });
}

async function renderAccess() {
  const box = $('access');
  box.replaceChildren();
  if (await hasSiteAccess()) return;
  box.append(el('div', { class: 'health', role: 'alert' },
    el('strong', {}, `${APP_NAME} needs access to ${siteList}`),
    el('p', {}, `Without it, ${APP_NAME} can't check ${siteList} for new listings. Your browser will ask you to confirm.`),
    el('button', {
      class: 'btn-link',
      type: 'button',
      // permissions.request must run directly in the click, with no await before it.
      onclick: () => {
        if (!isExtension) return;
        chrome.permissions.request({ origins: siteOrigins }).then(async (granted) => {
          if (!granted) return;
          await renderAccess();
          await send('checkNow');
        });
      },
    }, `Allow access to ${siteList}`),
  ));
}

// Feed

// "Sold 12 min after it was found", for the label's tooltip.
function statusTitle(item) {
  const mins = Math.max(1, Math.round((item.statusAt - item.foundAt) / 60_000));
  const after = mins < 60 ? `${mins} min` : mins < 2880 ? `${Math.round(mins / 60)} hr` : `${Math.round(mins / 1440)} days`;
  return item.status === 'sold' ? `Sold within ${after} of being found` : `Taken down within ${after} of being found, without selling`;
}

function renderFeed() {
  const list = $('feed');
  list.replaceChildren();
  $('filter').hidden = true;

  if (!state.searches.length) {
    list.append(el('li', { class: 'empty' },
      el('strong', {}, 'Add a search to start watching'),
      `${APP_NAME} checks ${siteList} every minute and alerts you on your desktop when something new matches.`,
      el('div', {}, el('button', { class: 'btn btn-primary', type: 'button', onclick: () => { selectTab('searches'); openForm(); } }, 'Add a search')),
    ));
    return;
  }
  if (!state.feed.length) {
    list.append(el('li', { class: 'empty' },
      el('strong', {}, 'No new listings yet'),
      'New matches show up here about a minute after they are listed. Listings that were already up when you saved a search are skipped.',
    ));
    return;
  }

  renderFilter();
  const now = Date.now();
  const items = feedFilter === PINNED ? state.feed.filter(isPinned)
    : feedFilter ? state.feed.filter((f) => f.searchId === feedFilter) : state.feed;
  if (!items.length && feedFilter === PINNED) {
    list.append(el('li', { class: 'empty' },
      el('strong', {}, 'Nothing pinned in the feed'),
      'Pinned listings that have left the feed are still in the Pinned tab.',
    ));
  }
  for (const item of items) list.append(listingRow(item, now, { showSearch: !feedFilter || feedFilter === PINNED }));
}

// Pinned tab: every pinned listing, newest pin first, even ones the feed has
// since dropped.
function renderPinned() {
  const list = $('pinned');
  list.replaceChildren();
  if (!state.pins.length) {
    list.append(el('li', { class: 'empty' },
      el('strong', {}, 'Nothing pinned yet'),
      'Pin a listing in the New tab to keep it here. Pinned listings stay until you unpin them, and still get marked Sold.',
      el('p', { class: 'upsell' }, el('b', {}, 'Price drops'), 'Find My Fashion Desktop checks your pinned listings and tells you when one gets cheaper.'),
    ));
    return;
  }
  const now = Date.now();
  for (const item of state.pins) list.append(listingRow(item, now, { showSearch: true }));
  // What the paid desktop app adds to pins.
  list.append(el('li', { class: 'upsell-row' },
    el('p', { class: 'upsell' }, el('b', {}, 'Price drops'), 'Find My Fashion Desktop checks your pinned listings and tells you when one gets cheaper.'),
  ));
}

const pinnedKeys = () => new Set(state.pins.map((p) => `${p.site}:${p.id}`));
const isPinned = (item) => pinnedKeys().has(`${item.site}:${item.id}`);

async function togglePin(item) {
  await api.togglePin(item);
  await reload();
}

const PIN_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3.5 20.5 9l-2.1.7-3.3 3.3.5 4.6-1.7 1.7-3.6-3.6L5 20.9 3.1 19l5.2-5.3-3.6-3.6 1.7-1.7 4.6.5 3.3-3.3z"/></svg>';

function listingRow(item, now, { showSearch }) {
  const age = now - item.foundAt;
  const pinned = isPinned(item);
  const pin = el('button', {
    class: 'pin',
    type: 'button',
    'aria-pressed': String(pinned),
    'aria-label': pinned ? 'Unpin' : 'Pin',
    title: pinned ? 'Unpin' : 'Pin to keep it in the Pinned tab',
    onclick: () => togglePin(item),
  });
  pin.innerHTML = PIN_ICON;
  return el('li', { class: 'listing' },
    el('a', {
      class: 'item',
      href: item.url,
      'data-status': item.status || null,
      'data-fresh': freshness(age),
      'data-found': String(item.foundAt),
      onclick: (e) => { e.preventDefault(); openUrl(item.url); },
    },
    item.image
      ? el('img', { class: 'thumb', src: item.image, alt: '', loading: 'lazy' })
      : el('div', { class: 'thumb placeholder', 'aria-hidden': 'true' }),
    el('div', {},
      el('p', { class: 'price-line' },
        el('span', { class: 'price' }, item.priceText || 'No price'),
        item.status ? el('span', { class: 'sold-tag', title: statusTitle(item) }, item.status === 'sold' ? 'Sold' : 'Ended') : null,
        item.condition ? el('span', { class: 'cond' }, item.condition) : null,
      ),
      el('p', { class: 'title', title: item.title }, tidyTitle(item.title)),
      el('p', { class: 'foot' },
        el('span', { class: 'age' }, foundText(age)),
        el('span', {}, siteName(item.site)),
        showSearch && item.keywords ? el('span', { class: 'from', title: `From your search: ${item.keywords}` }, item.keywords) : null,
      ),
    )),
    pin,
  );
}

// A dropdown of searches that have listings, so items can be browsed apart.
function renderFilter() {
  const counts = new Map();
  for (const f of state.feed) counts.set(f.searchId, (counts.get(f.searchId) ?? 0) + 1);
  const withItems = state.searches.filter((s) => counts.has(s.id));
  const pinnedInFeed = state.feed.filter(isPinned).length;
  if (feedFilter && feedFilter !== PINNED && !counts.has(feedFilter)) feedFilter = null;
  // Shown once there's a choice to make: two searches, or something pinned.
  $('filter').hidden = withItems.length < 2 && !pinnedInFeed && feedFilter !== PINNED;
  if ($('filter').hidden) { feedFilter = null; closeFilter(); return; }

  const current = withItems.find((s) => s.id === feedFilter);
  const onPinned = feedFilter === PINNED;
  $('filter-label').textContent = onPinned ? 'Pinned' : current ? current.keywords : 'All';
  $('filter-count').textContent = String(onPinned ? pinnedInFeed : current ? counts.get(current.id) : state.feed.length);
  $('filter-btn').title = onPinned ? 'Pinned listings' : current ? current.keywords : 'All searches';

  const option = (id, label, n) => el('button', {
    type: 'button',
    role: 'menuitemradio',
    'aria-checked': String(feedFilter === id),
    title: label,
    onclick: () => { feedFilter = id; closeFilter(true); renderFeed(); },
  }, el('span', { class: 'label' }, label), el('span', { class: 'n' }, String(n)));

  $('filter-menu').replaceChildren(
    option(null, 'All', state.feed.length),
    option(PINNED, 'Pinned', pinnedInFeed),
    ...withItems.map((s) => option(s.id, s.keywords, counts.get(s.id))),
  );
}

function openFilter() {
  $('filter-menu').hidden = false;
  $('filter-btn').setAttribute('aria-expanded', 'true');
  ($('filter-menu').querySelector('[aria-checked="true"]') ?? $('filter-menu').firstChild)?.focus();
}

function closeFilter(refocus = false) {
  $('filter-menu').hidden = true;
  $('filter-btn').setAttribute('aria-expanded', 'false');
  if (refocus) $('filter-btn').focus();
}

// Updates ages in place every second without rebuilding the list.
function tickAges() {
  const now = Date.now();
  for (const a of document.querySelectorAll('.item[data-found]')) {
    const age = now - Number(a.dataset.found);
    a.querySelector('.age').textContent = foundText(age);
    a.dataset.fresh = freshness(age);
  }
  renderStatus();
}

// Searches

function filtersText(s) {
  // Prices are compared in the currency of the eBay site the search uses.
  const site = SITES[s.site] ?? SITES.ebay;
  const currency = CURRENCY[site.domains[site.resolveDomain?.(s.domain) ?? s.domain]] ?? '';
  const parts = [];
  parts.push(s.maxPrice != null ? `Up to ${currency}${s.maxPrice}` : 'Any price');
  if (s.condition !== 'any') parts.push(s.condition);
  // Searches saved before the Region option was removed may name a country site.
  if (s.domain && s.domain !== 'any') parts.push(s.domain);
  return parts.join(', ');
}

function renderSearches() {
  const max = api.MAX_SEARCHES;
  const active = activeSearches().length;
  const full = active >= max;
  $('add-search').disabled = full;
  $('cap-note').textContent = full
    ? `${active} of ${max} searches in use. Pause or delete one to add another, or get the desktop version for up to 25.`
    : `${active} of ${max} searches in use`;

  const list = $('searches');
  list.replaceChildren();
  for (const s of state.searches) {
    let deleteArmed = false;
    const del = el('button', {
      class: 'btn-link',
      type: 'button',
      onclick: async () => {
        if (!deleteArmed) {
          deleteArmed = true;
          del.textContent = 'Confirm delete';
          setTimeout(() => { deleteArmed = false; del.textContent = 'Delete'; }, 3000);
          return;
        }
        await api.deleteSearch(s.id);
        await reload();
      },
    }, 'Delete');

    list.append(el('li', { class: 'search', 'data-paused': String(Boolean(s.paused)) },
      el('p', { class: 'search-name' }, s.keywords),
      el('p', { class: 'search-filters' }, `${s.site && s.site !== ALL_SITES ? `${siteName(s.site)}. ` : ''}${filtersText(s)}.${s.paused ? ' Paused.' : ''}${s.alerts === false ? ' No desktop alerts.' : ''}`),
      s.alsoKeywords?.length ? el('p', { class: 'search-extra' }, el('b', {}, 'Also: '), s.alsoKeywords.join(', ')) : null,
      s.exclude?.length ? el('p', { class: 'search-extra' }, el('b', {}, 'Leaving out: '), s.exclude.join(', ')) : null,
      s.sizes?.length ? el('p', { class: 'search-extra' }, el('b', {}, 'Sizes: '), s.sizes.join(', ')) : null,
      el('div', { class: 'search-actions' },
        el('label', { class: 'switch', title: s.paused ? 'Resume' : 'Pause' },
          el('input', {
            type: 'checkbox',
            checked: !s.paused,
            'aria-label': `Watch ${s.keywords}`,
            onchange: async (e) => {
              if (e.target.checked && full) { e.target.checked = false; return; }
              await api.updateSearch(s.id, { paused: !e.target.checked });
              await send('searchesChanged');
              await reload();
            },
          }),
          el('span', { 'aria-hidden': 'true' }),
        ),
        alertsButton(s),
        el('button', { class: 'btn-link', type: 'button', onclick: () => openForm(s) }, 'Edit'),
        del,
      ),
      s.lastError && !s.paused ? el('p', { class: 'search-error' }, s.lastError) : null,
    ));
  }
}

// Bell: desktop alerts on or off for one search. New matches still reach
// the feed either way. The menu's switch turns alerts off for every search.
const BELL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2H4.5z"/><path d="M10 20.5a2 2 0 0 0 4 0"/><path class="slash" d="M4 4l16 16"/></svg>';

function alertsButton(s) {
  const on = s.alerts !== false;
  const allOff = !state.notificationsOn;
  const btn = el('button', {
    class: 'bell',
    type: 'button',
    'aria-pressed': String(on),
    'data-all-off': allOff ? '' : null,
    'aria-label': `Desktop alerts for ${s.keywords}`,
    title: allOff
      ? 'Desktop alerts are off for every search in the menu'
      : on ? 'Desktop alerts on. Click to stop alerts for this search' : 'Desktop alerts off. Click to turn them on for this search',
    onclick: async () => {
      await api.updateSearch(s.id, { alerts: !on });
      await reload();
    },
  });
  btn.innerHTML = BELL;
  return btn;
}

// Form

function openForm(search = null) {
  const form = $('search-form');
  editingId = search?.id ?? null;
  form.reset();
  form.elements.keywords.value = search?.keywords ?? '';
  form.elements.alsoKeywords.value = (search?.alsoKeywords ?? []).join(', ');
  form.elements.exclude.value = (search?.exclude ?? []).join(', ');
  form.elements.sizes.value = (search?.sizes ?? []).join(', ');
  form.elements.maxPrice.value = search?.maxPrice ?? '';
  form.elements.condition.value = search?.condition ?? 'any';
  $('save-search').textContent = search ? 'Save changes' : 'Save search';
  setKeywordsError(false);
  setAlsoError('');
  form.hidden = false;
  $('searches-head').hidden = true;
  form.elements.keywords.focus();
}

function closeForm() {
  $('search-form').hidden = true;
  $('searches-head').hidden = false;
  editingId = null;
}

function setAlsoError(text) {
  const input = $('search-form').elements.alsoKeywords;
  input.setAttribute('aria-invalid', String(Boolean(text)));
  $('also-error').hidden = !text;
  $('also-error').textContent = text;
}

function setKeywordsError(on, text = "Enter what you're looking for.") {
  const input = $('search-form').elements.keywords;
  input.setAttribute('aria-invalid', String(on));
  $('keywords-error').hidden = !on;
  $('keywords-error').textContent = text;
}

async function saveForm(event) {
  event.preventDefault();
  const f = event.target.elements;
  const keywords = f.keywords.value.trim().replace(/\s+/g, ' ');
  if (!keywords) { setKeywordsError(true); f.keywords.focus(); return; }
  const lower = keywords.toLowerCase();
  const alsoKeywords = [...new Set(splitList(f.alsoKeywords.value))].filter((k) => k.toLowerCase() !== lower);
  if (alsoKeywords.length > MAX_ALSO) {
    setAlsoError(`Add up to ${MAX_ALSO} other names. Each one is an extra search.`);
    f.alsoKeywords.focus();
    return;
  }
  const exclude = [...new Set(splitList(f.exclude.value).map((w) => w.toLowerCase()))];
  // Kept as typed ("XL", "32x32"); case doesn't matter when matching.
  const sizes = splitList(f.sizes.value).filter((v, i, all) => all.findIndex((x) => x.toLowerCase() === v.toLowerCase()) === i);

  const existing = state.searches.find((s) => s.id === editingId);
  const price = f.maxPrice.value === '' ? null : Number(f.maxPrice.value);
  const search = {
    ...existing,
    id: existing?.id ?? crypto.randomUUID(),
    // Every search covers every supported site. Older searches set to one
    // site keep it.
    site: existing?.site ?? ALL_SITES,
    keywords,
    alsoKeywords,
    exclude,
    sizes,
    maxPrice: Number.isFinite(price) && price > 0 ? price : null,
    condition: f.condition.value,
    // No region choice: your own country's eBay, including sellers abroad
    // who ship to you. Older searches keep the country site they were set to.
    domain: existing?.domain ?? 'any',
    paused: existing?.paused ?? false,
    seeded: existing?.seeded ?? false,
    createdAt: existing?.createdAt ?? Date.now(),
  };

  try {
    await api.upsertSearch(search);
  } catch (err) {
    if (err.message === 'cap') {
      setKeywordsError(true, `You're watching ${api.MAX_SEARCHES} searches, the most the free version allows. Pause or delete one first.`);
      return;
    }
    throw err;
  }
  closeForm();
  await send('searchesChanged');
  await reload();
}

// Tabs

const TABS = ['feed', 'pinned', 'searches'];

function selectTab(name) {
  for (const tab of TABS) {
    const on = tab === name;
    $(`tab-${tab}`).setAttribute('aria-selected', String(on));
    $(`tab-${tab}`).tabIndex = on ? 0 : -1;
    $(`panel-${tab}`).hidden = !on;
  }
}

async function checkNow() {
  const btn = $('check-now');
  btn.disabled = true;
  btn.textContent = 'Refreshing';
  await send('checkNow');
  await reload();
  btn.disabled = false;
  btn.textContent = 'Refresh';
}

// Data

async function reload() {
  const [searches, feed, pins, health, meta, notificationsOn] = await Promise.all([
    api.getSearches(), api.getFeed(), api.getPins(), api.getHealth(), api.getMeta(), api.getNotificationsOn(),
  ]);
  state = { searches, feed, pins, health, meta, notificationsOn };
  renderStatus();
  renderHealth();
  renderFeed();
  renderPinned();
  renderSearches();
}

// Wire up

$('tab-feed').addEventListener('click', () => selectTab('feed'));
$('tab-pinned').addEventListener('click', () => selectTab('pinned'));
$('tab-searches').addEventListener('click', () => selectTab('searches'));
$('add-search').addEventListener('click', () => openForm());
$('cancel-search').addEventListener('click', closeForm);
$('check-now').addEventListener('click', checkNow);

// Desktop version: blinks and opens the desktop app's page until a working
// licence key is saved in Settings. Then it reads "Open desktop app", stops
// blinking and starts the installed app (through findmyfashion.app/open,
// which hands the browser the app's findmyfashion: link; the key goes after
// # so only that page sees it, for its download link). Settings then also
// has a link to download the app. The key is kept in synced settings and
// checked with the server each time the popup opens (it uses none of the
// licence's computer places); if the server can't be reached, it's trusted.
const DESKTOP_SITE = 'https://findmyfashion.app';
const getDesktop = $('get-desktop');
let desktopKey = null;

function showDesktopKey(key) {
  desktopKey = key;
  getDesktop.classList.toggle('owned', Boolean(key));
  getDesktop.textContent = key ? 'Open desktop app' : 'Desktop version';
  getDesktop.title = key ? 'Open Find My Fashion Desktop' : 'Checks as often as every 20 seconds, even with your browser closed';
  $('desktop-download').hidden = !key;
  $('desktop-key').value = key ?? '';
  $('desktop-key-save').textContent = key ? 'Remove' : 'Add';
  $('desktop-key').readOnly = Boolean(key);
}

/** true or false from the server, or null if it couldn't be reached. */
async function checkDesktopKey(key) {
  try {
    const res = await fetch(`${DESKTOP_SITE}/api/licence/check`, { method: 'POST', body: JSON.stringify({ key }) });
    return res.ok ? (await res.json()).ok === true : null;
  } catch {
    return null;
  }
}

getDesktop.addEventListener('click', () => {
  openUrl(desktopKey ? `${DESKTOP_SITE}/open#key=${encodeURIComponent(desktopKey)}` : DESKTOP_SITE);
});
$('desktop-download').addEventListener('click', () => {
  if (desktopKey) openUrl(`${DESKTOP_SITE}/download?key=${encodeURIComponent(desktopKey)}`);
});

$('desktop-key-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const note = $('desktop-key-note');
  if (desktopKey) {
    await api.setSetting('desktopKey', null);
    showDesktopKey(null);
    note.textContent = 'Key removed.';
    return;
  }
  const key = $('desktop-key').value.trim().toUpperCase();
  if (!/^(FMF-?)?([A-Z0-9]{4}-?){3}[A-Z0-9]{4}$/.test(key)) {
    note.textContent = 'Keys look like FMF-XXXX-XXXX-XXXX-XXXX.';
    return;
  }
  note.textContent = 'Checking…';
  const ok = await checkDesktopKey(key);
  if (ok === null) note.textContent = "Couldn't reach findmyfashion.app. Check your connection and try again.";
  else if (!ok) note.textContent = "That key doesn't work. Check it on your thank-you page or receipt email.";
  else {
    await api.setSetting('desktopKey', key);
    showDesktopKey(key);
    note.textContent = 'Thanks for buying Find My Fashion Desktop.';
  }
});

api.getSetting('desktopKey', null).then(async (key) => {
  if (!key) return;
  showDesktopKey(key);
  if ((await checkDesktopKey(key)) === false) {
    await api.setSetting('desktopKey', null);
    showDesktopKey(null);
  }
});

// Settings sidebar.
function openSettings() {
  $('scrim').hidden = false;
  $('settings').hidden = false;
  $('menu-btn').setAttribute('aria-expanded', 'true');
  $('settings-close').focus();
}
function closeSettings() {
  if ($('settings').hidden) return;
  $('scrim').hidden = true;
  $('settings').hidden = true;
  $('menu-btn').setAttribute('aria-expanded', 'false');
  $('menu-btn').focus();
}
$('menu-btn').addEventListener('click', openSettings);
$('settings-close').addEventListener('click', closeSettings);
$('scrim').addEventListener('click', closeSettings);
$('settings').addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { e.preventDefault(); closeSettings(); return; }
  if (e.key !== 'Tab') return;
  // Keep focus inside the sidebar while it's open.
  const focusable = [...$('settings').querySelectorAll('button, input')];
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});

$('notify-toggle').checked = await api.getNotificationsOn();
$('notify-toggle').addEventListener('change', async (e) => {
  await api.setNotificationsOn(e.target.checked);
  await reload(); // the bells show when every search's alerts are off
});

// Settings: send a sample desktop notification, to check Windows shows them.
$('test-notification').addEventListener('click', async () => {
  const note = $('test-note');
  note.textContent = 'Sending';
  const res = isExtension
    ? await chrome.runtime.sendMessage({ target: 'background', type: 'testNotification' }).catch((err) => ({ ok: false, error: String(err) }))
    : await previewNotification();
  note.textContent = res?.ok ? 'Sent. Check the corner of your screen.' : `Didn't send: ${res?.error ?? 'no reply'}`;
});
$('filter-btn').addEventListener('click', () => ($('filter-menu').hidden ? openFilter() : closeFilter()));
document.addEventListener('click', (e) => { if (!$('filter').contains(e.target)) closeFilter(); });
$('filter-menu').addEventListener('keydown', (e) => {
  const items = [...$('filter-menu').children];
  const i = items.indexOf(document.activeElement);
  if (e.key === 'Escape') { e.preventDefault(); closeFilter(true); }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
  else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
  else if (e.key === 'Tab') closeFilter();
});
$('search-form').addEventListener('submit', saveForm);
$('search-form').elements.keywords.addEventListener('input', () => setKeywordsError(false));
$('search-form').elements.alsoKeywords.addEventListener('input', () => setAlsoError(''));
document.querySelector('.tabs').addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  const i = TABS.findIndex((t) => $(`tab-${t}`).getAttribute('aria-selected') === 'true');
  const next = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
  selectTab(next);
  $(`tab-${next}`).focus();
});

let pending = null;
api.onChanged(() => {
  clearTimeout(pending);
  pending = setTimeout(reload, 150);
});

await reload();
// Design preview only: a list of patterns for the email, under the popup.
if (!isExtension) (await import('./mock-patterns.js')).showPatternGallery();
await renderAccess();
await api.clearUnread();
await send('clearBadge');
setInterval(tickAges, 1000);

// Design preview only: there's no extension background here, so show the
// same notification through the page's own notification API.
async function previewNotification() {
  if (!('Notification' in globalThis)) return { ok: false, error: 'this browser has no notifications' };
  if (Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted') {
    return { ok: false, error: 'notifications are blocked for this page' };
  }
  const [latest] = await api.getFeed();
  const l = latest ?? { title: 'Carhartt Detroit Jacket J97 Brown Duck Blanket Lined Size L', priceText: '$74.00', keywords: 'carhartt detroit jacket' };
  const n = new Notification(`${l.priceText} on eBay`, {
    body: `${l.title}\nYour search: ${l.keywords ?? 'carhartt detroit jacket'} (test)`,
    icon: '../icons/icon128.png',
  });
  if (l.url) n.onclick = () => window.open(l.url, '_blank');
  return { ok: true };
}
