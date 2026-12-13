import { getSite } from '../src/sites/registry.js';

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.target !== 'offscreen' || msg.type !== 'parse') return;
  try {
    const doc = new DOMParser().parseFromString(msg.html, 'text/html');
    const listings = getSite(msg.siteId).parse(doc, msg.search);
    sendResponse({ listings });
  } catch (err) {
    sendResponse({ error: String(err?.message || err) });
  }
});
