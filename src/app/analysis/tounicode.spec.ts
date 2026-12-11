import { describe, expect, it } from 'vitest';
import { MAX_MAPPINGS, parseToUnicode } from './tounicode';

const SKIA_LIKE = `/CIDInit /ProcSet findresource begin
12 dict begin
begincmap
/CMapName /Adobe-Identity-UCS def
1 begincodespacerange
<00> <FF>
endcodespacerange
4 beginbfchar
<01> <0020>
<08> <2019>
<29> <0048>
<A1> <00E7>
endbfchar
2 beginbfrange
<09> <0B> <0028>
<10> <12> [<0041> <0042> <00E9>]
endbfrange
endcmap`;

describe('parseToUnicode', () => {
  it('reads bfchar pairs and both bfrange forms', () => {
    const { codePoints, truncated } = parseToUnicode(SKIA_LIKE);
    expect(codePoints).toEqual([0x20, 0x28, 0x29, 0x2a, 0x41, 0x42, 0x48, 0xe7, 0xe9, 0x2019]);
    expect(truncated).toBe(false);
  });

  it('splits ligatures and decodes surrogate pairs', () => {
    const cmap = '2 beginbfchar\n<0001> <00660069>\n<0002> <D83DDE00>\nendbfchar';
    expect(parseToUnicode(cmap).codePoints).toEqual([0x66, 0x69, 0x1f600]);
  });

  it('ignores broken entries and lone surrogates', () => {
    const cmap = '3 beginbfchar\n<01> <D800>\n<02> <zz>\n<03> <0041>\nendbfchar\n1 beginbfrange\n<10> <05> <0061>\nendbfrange';
    expect(parseToUnicode(cmap).codePoints).toEqual([0x41]);
  });

  it('stops at the mapping limit', () => {
    const cmap = `1 beginbfrange\n<0000> <FFFF> <0000>\nendbfrange\n1 beginbfrange\n<0000> <FFFF> <0000>\nendbfrange`;
    const result = parseToUnicode(cmap);
    expect(result.truncated).toBe(true);
    expect(result.codePoints.length).toBeLessThanOrEqual(MAX_MAPPINGS);
  });

  it('returns nothing for an empty or unrelated stream', () => {
    expect(parseToUnicode('').codePoints).toEqual([]);
    expect(parseToUnicode('%!PS not a cmap').codePoints).toEqual([]);
  });
});
