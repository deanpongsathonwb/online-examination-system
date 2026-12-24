const segmenterCache = new Map<string, Intl.Segmenter>();

function getWordSegmenter(locale: string): Intl.Segmenter | null {
  if (typeof Intl === 'undefined' || !('Segmenter' in Intl)) {
    return null;
  }
  let cached = segmenterCache.get(locale);
  if (!cached) {
    cached = new Intl.Segmenter(locale, { granularity: 'word' });
    segmenterCache.set(locale, cached);
  }
  return cached;
}

/**
 * Inserts zero-width word break opportunities (\u200B) at natural word boundaries
 * for non-space-delimited languages such as Thai, so multi-line wrapping breaks
 * cleanly between words rather than mid-syllable or truncating with "...".
 */
export function segmentThaiText(text: string | null | undefined, locale = 'th'): string {
  if (!text) return '';
  const segmenter = getWordSegmenter(locale);
  if (!segmenter) return text;

  const segments = Array.from(segmenter.segment(text));
  if (segments.length <= 1) return text;

  let result = '';
  for (let i = 0; i < segments.length; i += 1) {
    const curr = segments[i].segment;
    const next = segments[i + 1]?.segment;
    result += curr;
    if (next && !/^\s+$/.test(curr) && !/^\s+$/.test(next)) {
      result += '\u200B';
    }
  }
  return result;
}
