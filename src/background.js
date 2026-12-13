import { pollDue } from './core/scheduler.js';
import { openFromNotification, setBadge } from './core/notifier.js';
import { getUnread } from './core/store.js';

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
  if (msg.type === 'clearBadge') {
    setBadge(0).then(() => sendResponse({ ok: true }));
    return true;
  }
});
