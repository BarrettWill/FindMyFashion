// Shortens listing titles for display by dropping words sellers add to get
// noticed but that say nothing about the item: shipping promises, hype and
// tag-style condition shorthand (the condition is shown on its own). The
// stored title is never changed; this is only what the popup and
// notifications show. Kept deliberately short: a word that could be part of
// a product name ("hot" in Hot Wheels, "vintage") stays.

const PHRASES = [
  // Shipping
  'free shipping', 'free ship', 'free postage', 'free p&p', 'ships free',
  'fast shipping', 'fast ship', 'fast free shipping', 'ships fast', 'ship fast',
  'quick ship', 'same day shipping', 'ships same day', 'ships today', 'ships next day',
  // Hype
  'must see', 'must have', 'hard to find', 'very rare', 'super rare', 'ultra rare', 'rare',
  'htf', 'l@@k', 'look!+', 'wow!*', 'stunning', 'amazing', 'awesome', 'gorgeous', 'beautiful',
  'grail', 'new listing', '100% authentic', '100% genuine', '100%',
  // Tag shorthand for condition
  'bnwt', 'nwt', 'nwot', 'nwob', 'bnib', 'nib', 'brand new with tags', 'new with tags', 'brand new',
];

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\+$/, '+').replace(/\\\*$/, '*');
const FILLER = new RegExp(
  `(?<![\\w@&])(?:${PHRASES.map((p) => escape(p).replace(/ /g, '\\s+')).join('|')})(?![\\w@&])`,
  'gi',
);
// Decoration: emoji and symbols, runs of !, and separators left stranded.
const DECORATION = /[\p{Extended_Pictographic}☀-➿️★☆✨✔✅❤]+|!{1,}|\*{2,}|~{2,}|={2,}/gu;

export function tidyTitle(title) {
  if (!title) return title;
  const out = title
    .replace(FILLER, ' ')
    .replace(DECORATION, ' ')
    .replace(/\s*[|/~•·]\s*(?=[|/~•·]|$)/g, ' ') // separators with nothing after them
    .replace(/^\s*[-|/~•·,:;]+\s*|\s*[-|/~•·,:;]+\s*$/g, '') // at either end
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/\(\s*\)|\[\s*\]/g, ' ') // emptied brackets
    .replace(/\s{2,}/g, ' ')
    .trim();
  return out.length >= 3 ? out : title;
}
