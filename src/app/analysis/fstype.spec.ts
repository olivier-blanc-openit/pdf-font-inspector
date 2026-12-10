import { describe, expect, it } from 'vitest';
import { decodeFsType, describeFsType } from './fstype';

describe('decodeFsType', () => {
  it.each([
    [0, 'installable'],
    [2, 'restricted'],
    [4, 'preview-print'],
    [8, 'editable'],
    [1, 'invalid'],
  ] as const)('decodes usage %i as %s', (raw, usage) => {
    expect(decodeFsType(raw).usage).toBe(usage);
  });

  it('applies the least restrictive usage when several bits are set', () => {
    expect(decodeFsType(0x0006).usage).toBe('preview-print');
    expect(decodeFsType(0x000e).usage).toBe('editable');
  });

  it('decodes the subsetting and bitmap flags', () => {
    const info = decodeFsType(0x0302);
    expect(info).toMatchObject({ usage: 'restricted', noSubsetting: true, bitmapOnly: true, unknownBits: 0 });
  });

  it('reports undocumented bits', () => {
    expect(decodeFsType(0x8004).unknownBits).toBe(0x8000);
    expect(decodeFsType(0x0001).unknownBits).toBe(0x0001);
  });

  it('describes a value in one line', () => {
    expect(describeFsType(decodeFsType(0))).toBe('0 — Installable');
    expect(describeFsType(decodeFsType(0x0102))).toBe('258 — Restricted license (embedding forbidden), no subsetting');
  });
});
