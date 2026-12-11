import { describe, expect, it } from 'vitest';
import { blockName, characterRows, compactRanges, formatCodePointRanges, groupByBlock, MAX_SHOWN_PER_ROW } from './unicode';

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

  it('builds one row per range within each block', () => {
    const rows = characterRows([0x20, 0x28, 0x29, 0x2a, 0x41, 0x42, 0x43, 0x7f, 0x80, 0xe7, 0xe001]);
    expect(rows.map((r) => [r.block, r.codePoints, r.characters.map((c) => c.text).join(' ')])).toEqual([
      ['Basic Latin', 'U+0020', 'space'],
      ['Basic Latin', 'U+0028–U+002A', '( ) *'],
      ['Basic Latin', 'U+0041–U+0043', 'A B C'],
      // U+007F and U+0080 are consecutive but in two blocks: two rows.
      ['Basic Latin', 'U+007F', 'U+007F'],
      ['Latin-1 Supplement', 'U+0080', 'U+0080'],
      ['Latin-1 Supplement', 'U+00E7', 'ç'],
      ['Private Use Area', 'U+E001', 'U+E001'],
    ]);
    expect(rows[0].characters[0]).toEqual({ text: 'space', named: true });
    expect(rows[2].characters[0]).toEqual({ text: 'A', named: false });
  });

  it('caps very long ranges', () => {
    const [row] = characterRows(Array.from({ length: 200 }, (_, i) => 0x4e00 + i));
    expect(row).toMatchObject({ block: 'CJK Unified Ideographs', count: 200, hidden: 200 - MAX_SHOWN_PER_ROW });
    expect(row.characters).toHaveLength(MAX_SHOWN_PER_ROW);
  });
});
