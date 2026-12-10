import { describe, expect, it } from 'vitest';
import { buildCff } from '../../../test/helpers/font-builders';
import { isCff, parseCff, parseDict } from './cff';

describe('parseCff', () => {
  it('reads the font name, notice, copyright and glyph count', () => {
    const cff = buildCff({
      fontName: 'ABCDEF+SourceSans3-Regular',
      notice: 'Source is a trademark of Adobe',
      copyright: 'Copyright 2010 Adobe',
      fullName: 'Source Sans 3',
      glyphs: 12,
    });
    expect(isCff(cff)).toBe(true);
    expect(parseCff(cff)).toEqual({
      majorVersion: 1,
      fontName: 'ABCDEF+SourceSans3-Regular',
      notice: 'Source is a trademark of Adobe',
      copyright: 'Copyright 2010 Adobe',
      fullName: 'Source Sans 3',
      familyName: undefined,
      cidKeyed: false,
      numGlyphs: 12,
    });
  });

  it('detects CID-keyed fonts (ROS operator)', () => {
    const info = parseCff(buildCff({ cidKeyed: true, notice: 'n' }));
    expect(info.cidKeyed).toBe(true);
    expect(info.notice).toBe('n');
    expect(info.numGlyphs).toBeNull();
  });

  it('reports only the version of a CFF2 program', () => {
    expect(parseCff(Uint8Array.from([2, 0, 5, 0, 0]))).toEqual({ majorVersion: 2, cidKeyed: false, numGlyphs: null });
  });

  it('fails cleanly on truncated data', () => {
    const cff = buildCff({ notice: 'Notice' });
    expect(() => parseCff(cff.subarray(0, 10))).toThrow(RangeError);
  });
});

describe('parseDict', () => {
  it('decodes every operand encoding', () => {
    const dict = parseDict(
      Uint8Array.from([
        139, // 0
        247, 0, // 108
        251, 0, // -108
        28, 0x12, 0x34, // 0x1234
        29, 0, 1, 0, 0, // 65536
        30, 0x1a, 0x2f, // real 1.2
        5, // operator FontBBox
        12, 30, // two-byte operator ROS
      ]),
    );
    expect(dict.get(5)?.slice(0, 5)).toEqual([0, 108, -108, 0x1234, 65536]);
    expect(Number.isNaN(dict.get(5)?.[5])).toBe(true);
    expect(dict.get(1230)).toEqual([]);
  });

  it('rejects reserved bytes', () => {
    expect(() => parseDict(Uint8Array.from([255]))).toThrow(/reserved/);
  });
});
