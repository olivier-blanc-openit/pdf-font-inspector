/**
 * Unicode helpers to describe a set of characters: blocks (from the Unicode
 * Character Database, Blocks.txt; the blocks a document font most often
 * covers), compact ranges and printable labels.
 */

const BLOCKS: readonly [number, number, string][] = [
  [0x0000, 0x007f, 'Basic Latin'],
  [0x0080, 0x00ff, 'Latin-1 Supplement'],
  [0x0100, 0x017f, 'Latin Extended-A'],
  [0x0180, 0x024f, 'Latin Extended-B'],
  [0x0250, 0x02af, 'IPA Extensions'],
  [0x02b0, 0x02ff, 'Spacing Modifier Letters'],
  [0x0300, 0x036f, 'Combining Diacritical Marks'],
  [0x0370, 0x03ff, 'Greek and Coptic'],
  [0x0400, 0x04ff, 'Cyrillic'],
  [0x0500, 0x052f, 'Cyrillic Supplement'],
  [0x0590, 0x05ff, 'Hebrew'],
  [0x0600, 0x06ff, 'Arabic'],
  [0x0e00, 0x0e7f, 'Thai'],
  [0x1e00, 0x1eff, 'Latin Extended Additional'],
  [0x1f00, 0x1fff, 'Greek Extended'],
  [0x2000, 0x206f, 'General Punctuation'],
  [0x2070, 0x209f, 'Superscripts and Subscripts'],
  [0x20a0, 0x20cf, 'Currency Symbols'],
  [0x20d0, 0x20ff, 'Combining Marks for Symbols'],
  [0x2100, 0x214f, 'Letterlike Symbols'],
  [0x2150, 0x218f, 'Number Forms'],
  [0x2190, 0x21ff, 'Arrows'],
  [0x2200, 0x22ff, 'Mathematical Operators'],
  [0x2300, 0x23ff, 'Miscellaneous Technical'],
  [0x2400, 0x243f, 'Control Pictures'],
  [0x2460, 0x24ff, 'Enclosed Alphanumerics'],
  [0x2500, 0x257f, 'Box Drawing'],
  [0x2580, 0x259f, 'Block Elements'],
  [0x25a0, 0x25ff, 'Geometric Shapes'],
  [0x2600, 0x26ff, 'Miscellaneous Symbols'],
  [0x2700, 0x27bf, 'Dingbats'],
  [0x2b00, 0x2bff, 'Miscellaneous Symbols and Arrows'],
  [0x3000, 0x303f, 'CJK Symbols and Punctuation'],
  [0x3040, 0x309f, 'Hiragana'],
  [0x30a0, 0x30ff, 'Katakana'],
  [0x4e00, 0x9fff, 'CJK Unified Ideographs'],
  [0xac00, 0xd7af, 'Hangul Syllables'],
  [0xe000, 0xf8ff, 'Private Use Area'],
  [0xfb00, 0xfb4f, 'Alphabetic Presentation Forms'],
  [0xfe00, 0xfe0f, 'Variation Selectors'],
  [0xff00, 0xffef, 'Halfwidth and Fullwidth Forms'],
  [0xfff0, 0xffff, 'Specials'],
  [0x1f300, 0x1f5ff, 'Miscellaneous Symbols and Pictographs'],
  [0x1f600, 0x1f64f, 'Emoticons'],
  [0xf0000, 0x10ffff, 'Supplementary Private Use Area'],
];

export function blockName(codePoint: number): string {
  const block = BLOCKS.find(([start, end]) => codePoint >= start && codePoint <= end);
  return block ? block[2] : 'Other';
}

export interface UnicodeBlockGroup {
  readonly name: string;
  readonly codePoints: number[];
}

/** Groups sorted code points by Unicode block, in code point order. */
export function groupByBlock(codePoints: readonly number[]): UnicodeBlockGroup[] {
  const groups: { name: string; codePoints: number[] }[] = [];
  for (const codePoint of [...codePoints].sort((a, b) => a - b)) {
    const name = blockName(codePoint);
    const last = groups[groups.length - 1];
    if (last && last.name === name) last.codePoints.push(codePoint);
    else groups.push({ name, codePoints: [codePoint] });
  }
  return groups;
}

/** Runs of consecutive code points: [0x41, 0x42, 0x43, 0x45] → [[0x41, 0x43], [0x45, 0x45]]. */
export function compactRanges(codePoints: readonly number[]): [number, number][] {
  const sorted = [...new Set(codePoints)].sort((a, b) => a - b);
  const ranges: [number, number][] = [];
  for (const codePoint of sorted) {
    const last = ranges[ranges.length - 1];
    if (last && codePoint === last[1] + 1) last[1] = codePoint;
    else ranges.push([codePoint, codePoint]);
  }
  return ranges;
}

export function formatCodePoint(codePoint: number): string {
  return `U+${codePoint.toString(16).toUpperCase().padStart(4, '0')}`;
}

/** "U+0020, U+0028–U+002A, U+00E7" */
export function formatCodePointRanges(codePoints: readonly number[]): string {
  return compactRanges(codePoints)
    .map(([start, end]) => (start === end ? formatCodePoint(start) : `${formatCodePoint(start)}–${formatCodePoint(end)}`))
    .join(', ');
}

/** True when the character can be shown as itself (not a control, space, mark or private-use code point). */
export function isPrintable(codePoint: number): boolean {
  if (codePoint <= 0x20 || (codePoint >= 0x7f && codePoint <= 0xa0) || codePoint === 0xad) return false;
  if (codePoint >= 0x2000 && codePoint <= 0x200f) return false;
  if (codePoint >= 0x2028 && codePoint <= 0x202f) return false;
  if (codePoint >= 0x0300 && codePoint <= 0x036f) return false;
  if ((codePoint >= 0xe000 && codePoint <= 0xf8ff) || codePoint >= 0xf0000) return false;
  if (codePoint >= 0xfff0) return false;
  return true;
}

const NAMED: Record<number, string> = { 0x20: 'space', 0xa0: 'no-break space', 0x09: 'tab', 0xad: 'soft hyphen', 0x200b: 'zero-width space' };

/** "L" for letters, "N" for digits, null otherwise: only letter or digit runs read well as "A–Z" or "0–9". */
function kind(codePoint: number): 'L' | 'N' | null {
  const char = String.fromCodePoint(codePoint);
  return /\p{L}/u.test(char) ? 'L' : /\p{Nd}/u.test(char) ? 'N' : null;
}

export interface CharacterItem {
  /** The character itself, or its name / U+XXXX value when it cannot be shown. */
  readonly from: string;
  /** Last character of a run of letters or digits ("A" to "J"). */
  readonly to?: string;
  /** True when `from` is a name or a U+XXXX value, not the character itself. */
  readonly named: boolean;
}

/**
 * Characters as display items: single characters, or runs of 3 or more
 * letters or digits ("A" to "J"). Punctuation is listed one by one.
 */
export function characterItems(codePoints: readonly number[]): CharacterItem[] {
  const label = (cp: number) => (isPrintable(cp) ? String.fromCodePoint(cp) : (NAMED[cp] ?? formatCodePoint(cp)));
  const items: CharacterItem[] = [];
  for (const [start, end] of compactRanges(codePoints)) {
    // Split each run of consecutive code points into letters, digits and the rest.
    let runStart = start;
    for (let cp = start; cp <= end; cp++) {
      const runKind = kind(runStart);
      if (cp < end && runKind !== null && kind(cp + 1) === runKind) continue;
      if (runKind !== null && cp - runStart >= 2 && isPrintable(runStart) && isPrintable(cp)) {
        items.push({ from: label(runStart), to: label(cp), named: false });
      } else {
        for (let each = runStart; each <= cp; each++) items.push({ from: label(each), named: !isPrintable(each) });
      }
      runStart = cp + 1;
    }
  }
  return items;
}

/** Plain-text form of {@link characterItems}: "space, (, ), 0 to 9, A, B". */
export function formatCharacters(codePoints: readonly number[]): string {
  return characterItems(codePoints)
    .map((item) => (item.to ? `${item.from} to ${item.to}` : item.from))
    .join(', ');
}
