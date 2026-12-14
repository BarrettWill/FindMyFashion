// Desktop notifications. One per poll per search: a single new listing gets
// its own alert, several are grouped so a busy search can't flood the screen.

import { tidyTitle } from './titles.js';

const ICON = 'icons/icon128.png';

// Turned off with the "Desktop notifications" switch in settings. That choice
// is per computer (chrome.storage.local), since you may only want pop-ups on
// one of them. The test button passes force to show one anyway.
export async function notificationsOn() {
  const { notifications } = await chrome.storage.local.get('notifications');
  return notifications !== false;
}

// A search can also have its own alerts turned off (alerts: false). Its new
// listings still go to the feed and the toolbar count.
export async function notify(search, siteName, listings, searchUrl, { force = false } = {}) {
  if (!listings.length) return;
  if (!force && (search.alerts === false || !(await notificationsOn()))) return;
  const id = `fmf-${search.id}-${Date.now()}`;
  let options;
  let url;

  if (listings.length === 1) {
    const l = listings[0];
    url = l.url;
    options = {
      title: l.priceText ? `${l.priceText} on ${siteName}` : `New on ${siteName}`,
      message: tidyTitle(l.title),
      contextMessage: `Your search: ${search.keywords}`,
    };
  } else {
    url = searchUrl;
    options = {
      title: `${listings.length} new listings on ${siteName}`,
      message: listings.slice(0, 3).map((l) => `${l.priceText} ${tidyTitle(l.title)}`).join('\n'),
      contextMessage: `Your search: ${search.keywords}`,
    };
  }

  await chrome.storage.session.set({ [id]: url });
  const base = { type: 'basic', iconUrl: ICON, title: options.title, message: options.message };
  try {
    await chrome.notifications.create(id, { ...base, priority: 2, contextMessage: options.contextMessage });
  } catch {
    // Firefox rejects priority and contextMessage; fold the search into the message.
    await chrome.notifications.create(id, { ...base, message: `${options.message}\n${options.contextMessage}` });
  }
}

export async function openFromNotification(id) {
  const out = await chrome.storage.session.get(id);
  if (out[id]) await chrome.tabs.create({ url: out[id] });
  await chrome.notifications.clear(id);
  await chrome.storage.session.remove(id);
}

// The number on the toolbar icon: new listings since the popup was last
// opened. Dark green (the splat label colour) with white text, so it stays
// clear against the lime icon; past 99 it reads "99+".
export async function setBadge(count) {
  await chrome.action.setBadgeBackgroundColor({ color: '#0B5E2A' });
  await chrome.action.setBadgeTextColor?.({ color: '#FFFFFF' });
  await chrome.action.setBadgeText({ text: count > 99 ? '99+' : count ? String(count) : '' });
}
