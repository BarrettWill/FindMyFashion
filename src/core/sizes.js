// Size filter for searches. A search can list sizes ("M, L, 32x32"); a
// listing is kept when it matches any of them.
//
// - Sites that give each listing a size (Vinted: "M / US 8-10") are matched
//   on that, part by part.
// - Sites that only give a title (eBay's results) are matched on sizes the
//   title mentions, like "Size L", "Men's Large" or "32x32". Listings whose
//   titles don't mention one of the sizes are dropped.

// Letter sizes and the words sellers use for them.
const LETTER_SIZES = {
  xxs: ['xxs', '2xs', 'xx-small', 'xx small'],
  xs: ['xs', 'x-small', 'x small', 'extra small'],
  s: ['s', 'small', 'sm'],
  m: ['m', 'medium', 'med', 'md'],
  l: ['l', 'large', 'lg', 'lrg'],
  xl: ['xl', 'x-large', 'x large', 'extra large', '1x'],
  xxl: ['xxl', '2xl', 'xx-large', 'xx large', '2x'],
  xxxl: ['xxxl', '3xl', 'xxx-large', 'xxx large', '3x'],
  xxxxl: ['xxxxl', '4xl', '4x'],
};
const ALIAS_TO_LETTER = new Map(
  Object.entries(LETTER_SIZES).flatMap(([code, words]) => words.map((w) => [w, code])),
);

const clean = (s) => String(s).toLowerCase().replace(/\s+/g, ' ').replace(/^(size|sz)\.?\s*/, '').trim();

// One comparable form per size: letter sizes collapse to their code, so
// "Large", "L" and "lg" are the same size.
export function canonicalSize(s) {
  const c = clean(s);
  return ALIAS_TO_LETTER.get(c) ?? c.replace(/\s+/g, '');
}

// "M / US 8-10" -> ["m", "us8-10", "8-10"]; "24M | 2T/2" -> ["24m", "2t", "2"].
function sizeParts(size) {
  return String(size)
    .split(/[/|,]/)
    .map((p) => p.trim())
    .filter(Boolean)
    .flatMap((p) => {
      const forms = [canonicalSize(p)];
      // "L (Boy)", "10 (Women's)": the size without the note too.
      const plain = p.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
      if (plain && plain !== p) forms.push(canonicalSize(plain));
      const bare = p.replace(/^(?:(?:us|uk|eu|it|fr)\s*|[wl](?=\d))/i, '');
      if (bare !== p) forms.push(canonicalSize(bare));
      return forms;
    });
}

// A listing's own size field matches one of the wanted sizes.
export function sizeFieldMatches(size, wanted) {
  if (!wanted?.length) return true;
  if (!size) return false;
  const have = new Set(sizeParts(size));
  return wanted.some((w) => have.has(canonicalSize(w)));
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// "Whole word" for sizes, which can contain dashes and dots.
const word = (s) => `(?<![\\p{L}\\p{N}])${s}(?![\\p{L}\\p{N}])`;
// The same, and a number can't run on into decimals ("10" isn't "10.5").
const num = (s) => `(?<![\\p{L}\\p{N}.,])${s}(?![\\p{L}\\p{N}]|[.,]\\d)`;
const LEAD = String.raw`(?:size|sz\.?|men'?s|women'?s|womens|mens|ladies|youth|kids|us|uk|eu)\s*:?\s*`;

function titlePatterns(wanted) {
  const code = canonicalSize(wanted);
  const letters = LETTER_SIZES[code];
  if (letters) {
    return letters.map((alias) => {
      const a = escape(alias).replace(/\\? /g, '[\\s-]?');
      // A lone S, M or L only counts after "size", "men's" and so on, or in
      // brackets, since a single letter turns up in titles for other reasons.
      if (alias.length === 1) return new RegExp(`${LEAD}${word(a)}|\\(${a}\\)|${word(a)}\\s*$`, 'iu');
      return new RegExp(word(a), 'iu');
    });
  }
  const raw = escape(clean(wanted)).replace(/\\? /g, '\\s*');
  // A bare number ("10") only counts as a size after "size", "US" and so on.
  if (/^\d+(\.\d+)?$/.test(clean(wanted))) return [new RegExp(`${LEAD}${num(raw)}|${num(raw)}\\s*(?:us|uk|eu)\\b`, 'iu')];
  return [new RegExp(word(raw), 'iu')];
}

// The title mentions one of the wanted sizes.
export function titleMentionsSize(title, wanted) {
  if (!wanted?.length) return true;
  return wanted.some((w) => titlePatterns(w).some((re) => re.test(title)));
}
