// Desktop notifications. One per poll per search: a single new listing gets
// its own alert, several are grouped so a busy search can't flood the screen.

const ICON = 'icons/icon128.png';

export async function notify(search, siteName, listings, searchUrl) {
  if (!listings.length) return;
  const id = `fmf-${search.id}-${Date.now()}`;
  let options;
  let url;

  if (listings.length === 1) {
    const l = listings[0];
    url = l.url;
    options = {
      title: l.priceText ? `${l.priceText} on ${siteName}` : `New on ${siteName}`,
      message: l.title,
      contextMessage: `Your search: ${search.keywords}`,
    };
  } else {
    url = searchUrl;
    options = {
      title: `${listings.length} new listings on ${siteName}`,
      message: listings.slice(0, 3).map((l) => `${l.priceText} ${l.title}`).join('\n'),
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

export async function setBadge(count) {
  await chrome.action.setBadgeBackgroundColor({ color: '#E2336B' });
  await chrome.action.setBadgeText({ text: count ? String(Math.min(count, 99)) : '' });
}
