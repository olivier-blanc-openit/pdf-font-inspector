import { describe, expect, it } from 'vitest';
import { blockName, characterItems, compactRanges, formatCharacters, formatCodePointRanges, groupByBlock } from './unicode';

describe('unicode helpers', () => {
  it('names blocks', () => {
    expect(blockName(0x41)).toBe('Basic Latin');
    expect(blockName(0xe7)).toBe('Latin-1 Supplement');
    expect(blockName(0x2019)).toBe('General Punctuation');
    expect(blockName(0xe010)).toBe('Private Use Area');
    expect(blockName(0x0f00)).toBe('Other');
  });

  it('groups code points by block, in order', () => {
    expect(groupByBlock([0x2019, 0x41, 0xe7, 0x42])).toEqual([
      { name: 'Basic Latin', codePoints: [0x41, 0x42] },
      { name: 'Latin-1 Supplement', codePoints: [0xe7] },
      { name: 'General Punctuation', codePoints: [0x2019] },
    ]);
  });

  it('compacts ranges', () => {
    expect(compactRanges([0x45, 0x41, 0x42, 0x43, 0x43])).toEqual([
      [0x41, 0x43],
      [0x45, 0x45],
    ]);
    expect(formatCodePointRanges([0x20, 0x28, 0x29, 0x2a, 0xe7])).toBe('U+0020, U+0028–U+002A, U+00E7');
  });

  it('formats characters readably', () => {
    const digitsAndLetters = [0x20, 0x28, 0x29, ...Array.from({ length: 10 }, (_, i) => 0x30 + i), 0x41, 0x42, 0xe7, 0xe001];
    expect(formatCharacters(digitsAndLetters)).toBe('space, (, ), 0 to 9, A, B, ç, U+E001');
    expect(characterItems(digitsAndLetters)).toContainEqual({ from: '0', to: '9', named: false });
    expect(characterItems(digitsAndLetters)).toContainEqual({ from: 'space', named: true });
  });

  it('lists punctuation one by one instead of as a range', () => {
    expect(formatCharacters([0x27, 0x28, 0x29, 0x2a, 0x2c, 0x2d, 0x2e, 0x2f, 0x30, 0x31, 0x32, 0x3a])).toBe("', (, ), *, ,, -, ., /, 0 to 2, :");
  });
});
