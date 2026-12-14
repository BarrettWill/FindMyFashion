import { pollDue } from './core/scheduler.js';
import { notify, openFromNotification, setBadge } from './core/notifier.js';
import { forgetSearch, getFeed, getUnread, onSearchesSynced } from './core/store.js';

// chrome.alarms can fire every 30 s at most (Chrome 120+). Each search sets
// its own pace inside the scheduler, so this is just the heartbeat.
const ALARM = 'poll';

async function ensureAlarm() {
  if (!(await chrome.alarms.get(ALARM))) {
    await chrome.alarms.create(ALARM, { periodInMinutes: 0.5, delayInMinutes: 0.1 });
  }
}

chrome.runtime.onInstalled.addListener(ensureAlarm);
chrome.runtime.onStartup.addListener(async () => {
  await ensureAlarm();
  await setBadge(await getUnread());
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM) pollDue();
});

chrome.notifications.onClicked.addListener(openFromNotification);

// Searches added, edited or deleted on another computer arrive through the
// browser's sync. Tidy up after deleted ones, and check new or edited ones
// straight away (they start by quietly noting what's already listed).
onSearchesSynced(async (changes) => {
  for (const c of changes) if (c.deleted) await forgetSearch(c.id);
  await pollDue();
});

// Firefox closes the popup while it asks for site access, so start checking
// from here as soon as access is granted.
chrome.permissions.onAdded.addListener(() => pollDue({ force: true }));

// Messages from the popup.
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.target !== 'background') return;
  if (msg.type === 'checkNow') {
    pollDue({ force: true }).then(() => sendResponse({ ok: true }));
    return true; // keep the channel open for the async reply
  }
  if (msg.type === 'searchesChanged') {
    pollDue().then(() => sendResponse({ ok: true }));
    return true;
  }
  if (msg.type === 'testNotification') {
    sendTestNotification()
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }
  if (msg.type === 'clearBadge') {
    setBadge(0).then(() => sendResponse({ ok: true }));
    return true;
  }
});

// Dev tool: shows a real notification using the newest listing in the feed,
// or a made-up one if the feed is empty. Clicking it opens the listing.
async function sendTestNotification() {
  const [latest] = await getFeed();
  const listing = latest ?? {
    id: 'test',
    title: 'Carhartt Detroit Jacket J97 Brown Duck Blanket Lined Size L',
    priceText: '$74.00',
    url: 'https://www.ebay.com/sch/i.html?_nkw=carhartt+detroit+jacket&_sop=10',
  };
  const search = { id: 'test', keywords: `${latest?.keywords ?? 'carhartt detroit jacket'} (test)` };
  await notify(search, 'eBay', [listing], listing.url, { force: true });
  // Show the toolbar number too, one more than now. Opening the popup clears
  // it as usual; the test listing isn't added to the feed.
  await setBadge((await getUnread()) + 1);
}
