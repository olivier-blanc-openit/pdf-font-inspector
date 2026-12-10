import { describe, expect, it } from 'vitest';
import { cleanOptional, cleanText, decodeMacRoman, parsePdfDate } from './text';

describe('cleanText', () => {
  it('removes control and bidi override characters and trims', () => {
    expect(cleanText('  a\u0000b\u0007c\u202Ed\uFEFF\r\ne\t ')).toBe('abcd\ne');
  });

  it('removes spaces before line breaks', () => {
    expect(cleanText('Example Foundry. \nCopyright')).toBe('Example Foundry.\nCopyright');
  });

  it('caps the length', () => {
    expect(cleanText('abcdef', 3)).toBe('abc…');
  });

  it('maps empty strings to undefined', () => {
    expect(cleanOptional('\u0000 ')).toBeUndefined();
    expect(cleanOptional(undefined)).toBeUndefined();
  });
});

describe('decodeMacRoman', () => {
  it('covers the 128 high code points', () => {
    const all = decodeMacRoman(Uint8Array.from({ length: 128 }, (_, i) => i + 0x80));
    expect(all).toHaveLength(128);
    expect(all[0xa9 - 0x80]).toBe('©');
    expect(all[0xca - 0x80]).toBe('\u00A0');
    expect(all[0xdb - 0x80]).toBe('€');
    expect(all[0xff - 0x80]).toBe('ˇ');
  });
});

describe('parsePdfDate', () => {
  it.each([
    ["D:20260101100916+00'00'", '2026-01-01T10:09:16+00:00'],
    ["D:20260101111532+01'00'", '2026-01-01T11:15:32+01:00'],
    ['D:20260101111532Z', '2026-01-01T11:15:32Z'],
    ['D:2026', '2026-01-01T00:00:00'],
    ['20260101', '2026-01-01T00:00:00'],
  ])('parses %s', (input, expected) => {
    expect(parsePdfDate(input)).toBe(expected);
  });

  it('rejects invalid dates', () => {
    expect(parsePdfDate('D:20261399')).toBeUndefined();
    expect(parsePdfDate('yesterday')).toBeUndefined();
    expect(parsePdfDate(undefined)).toBeUndefined();
  });
});
