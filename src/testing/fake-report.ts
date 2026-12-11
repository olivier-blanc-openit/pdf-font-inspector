import type { FontObject, FontReport } from '../app/analysis/model';
import { groupFonts, summarize } from '../app/analysis/summary';

/** A font object with sensible defaults, for component tests. */
export function fakeFont(overrides: Partial<FontObject> = {}): FontObject {
  return {
    id: '4 0 R',
    objectNumber: 4,
    name: 'ABCDEF+Example-Regular',
    baseName: 'Example-Regular',
    subsetPrefix: 'ABCDEF',
    nameSource: 'BaseFont',
    subtype: 'Type0',
    descendantSubtype: 'CIDFontType2',
    category: 'subset',
    program: {
      stream: 'FontFile2',
      streamSubtype: null,
      format: 'truetype',
      decodedSize: 2048,
      storedSize: 1024,
      fsType: { raw: 0, usage: 'installable', noSubsetting: false, bitmapOnly: false, unknownBits: 0 },
      fsTypeSource: 'OS/2',
      names: { copyright: 'Copyright Example' },
      numGlyphs: 10,
      outlinedGlyphs: 4,
      tables: ['OS/2', 'cvt ', 'glyf', 'name'],
      missingTables: ['cmap', 'post'],
      cidKeyed: false,
    },
    charProcs: null,
    glyphCount: 10,
    encoding: 'Identity-H',
    toUnicode: true,
    characters: { codePoints: [0x20, 0x41, 0x42, 0x43, 0x44, 0xe9, 0x2019], truncated: false },
    standard14: false,
    pages: [1, 2, 3],
    alerts: [],
    notes: [],
    warnings: [],
    ...overrides,
  };
}

export function fakeReport(fonts: FontObject[] = [fakeFont()]): FontReport {
  const groups = groupFonts(fonts);
  return {
    schemaVersion: 1,
    document: { fileName: 'sample.pdf', fileSize: 4096, pdfVersion: '1.7', pageCount: 3, producer: 'Test producer' },
    fonts,
    groups,
    summary: summarize(groups, fonts.length),
    warnings: [],
  };
}
