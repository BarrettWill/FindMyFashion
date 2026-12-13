// Chrome runs the background as a service worker with no DOMParser, so HTML
// is parsed in an offscreen document that imports the same site adapters.
// Firefox runs it as a background page, which has DOMParser: parse in place.

import { getSite } from '../sites/registry.js';

const hasDom = typeof DOMParser !== 'undefined';

const OFFSCREEN_URL = 'offscreen/offscreen.html';
let creating = null;

async function ensureOffscreen() {
  const contexts = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT'],
    documentUrls: [chrome.runtime.getURL(OFFSCREEN_URL)],
  });
  if (contexts.length) return;
  if (!creating) {
    creating = chrome.offscreen
      .createDocument({
        url: OFFSCREEN_URL,
        reasons: ['DOM_PARSER'],
        justification: 'Parse marketplace search result pages into listings.',
      })
      .finally(() => { creating = null; });
  }
  await creating;
}

export async function parseListings(siteId, html, search) {
  if (hasDom) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return getSite(siteId).parse(doc, search);
  }
  await ensureOffscreen();
  const res = await chrome.runtime.sendMessage({
    target: 'offscreen',
    type: 'parse',
    siteId,
    html,
    search,
  });
  if (!res || res.error) throw new Error(res?.error || 'Parser did not respond.');
  return res.listings;
}
