import { fakeFont } from '../../testing/fake-report';
import { formatBytes, formatPdfDate, fsTypeLabel, glyphLabel, pdfTypeLabel, programLabel, sizeLabel } from './format';

describe('format', () => {
  it('formats sizes', () => {
    expect(formatBytes(1)).toBe('1 byte');
    expect(formatBytes(1000)).toBe('1,000 bytes');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(17664)).toBe('17 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
  });

  it('formats PDF dates', () => {
    expect(formatPdfDate('2026-01-01T10:15:32+01:00')).toBe('2026-01-01 10:15:32 (UTC+01:00)');
    expect(formatPdfDate('2026-01-01T10:15:32Z')).toBe('2026-01-01 10:15:32 (UTC)');
    expect(formatPdfDate('2026-01-01T10:15:32')).toBe('2026-01-01 10:15:32');
    expect(formatPdfDate(undefined)).toBeUndefined();
  });

  it('labels PDF types and programs', () => {
    expect(pdfTypeLabel({ subtype: 'Type0', descendantSubtype: 'CIDFontType2' })).toBe('Type 0 / CIDFontType2');
    expect(pdfTypeLabel({ subtype: 'TrueType', descendantSubtype: null })).toBe('TrueType');
    expect(programLabel({ ...fakeFont().program!, stream: 'FontFile3', streamSubtype: 'Type1C', format: 'cff' })).toBe(
      'FontFile3 /Type1C · CFF (Compact Font Format)',
    );
  });

  it('explains missing embedding permissions', () => {
    const program = fakeFont().program!;
    expect(fsTypeLabel(fakeFont())).toBe('0 — Installable');
    expect(fsTypeLabel(fakeFont({ category: 'type3', program: null }))).toMatch(/Not applicable/);
    expect(fsTypeLabel(fakeFont({ category: 'not-embedded', program: null }))).toMatch(/not embedded/);
    expect(fsTypeLabel(fakeFont({ program: { ...program, fsType: null, format: 'cff', tables: null } }))).toMatch(/CFF has no OS\/2/);
    expect(fsTypeLabel(fakeFont({ program: { ...program, fsType: null, missingTables: ['OS/2'] } }))).toMatch(/no OS\/2 table/);
  });

  it('labels glyphs and sizes', () => {
    expect(glyphLabel(fakeFont())).toBe('10 glyphs (4 drawn, 6 empty slots)');
    const subset = { ...fakeFont().program!, numGlyphs: 2184, outlinedGlyphs: 2 };
    expect(glyphLabel(fakeFont({ program: subset }))).toBe('2184 glyphs (2 drawn, 2182 empty slots)');
    expect(glyphLabel(fakeFont({ program: { ...subset, numGlyphs: 3 } }))).toBe('3 glyphs (2 drawn, 1 empty slot)');
    expect(glyphLabel(fakeFont({ category: 'type3', program: null, charProcs: 39 }))).toBe('39 glyph procedures');
    expect(sizeLabel(fakeFont().program)).toBe('2.0 KB (1.0 KB compressed)');
    expect(sizeLabel(null)).toBe('—');
  });
});
