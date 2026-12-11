/**
 * Integration tests on real PDFs printed by Microsoft Edge (Skia/PDF m156).
 * The files belong to a client and are NOT versioned: put them in
 * test/fixtures/private/ (git-ignored) or point PDF_FIXTURES_DIR to them.
 * Each test is skipped when its file is absent.
 *
 * Expected values were cross-checked with `pdffonts` (object numbers, types)
 * and reference/polices_pdf.py (CharProcs counts, fsType, copyright).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyzePdf } from './analyze-pdf';
import { FontObject, FontReport } from './model';

const FIXTURES = process.env['PDF_FIXTURES_DIR'] ?? resolve(__dirname, '../../../test/fixtures/private');
const GOOGLE_RED_HAT = 'Digitized data copyright (c) 2010 Example Foundry.\nCopyright (c) 2012 Another Foundry, Inc.';

function describePdf(file: string, body: (load: () => Promise<FontReport>) => void): void {
  const path = join(FIXTURES, file);
  let cached: Promise<FontReport> | undefined;
  const load = () => (cached ??= analyzePdf(readFileSync(path), { fileName: file }));
  describe.skipIf(!existsSync(path))(file, () => body(load));
}

/** [object number, name, subtype, category, glyph count] */
type Row = [number, string, string, FontObject['category'], number];

function rows(report: FontReport): Row[] {
  return report.fonts.map((f) => [f.objectNumber!, f.name, f.subtype, f.category, f.glyphCount!]);
}

function only(report: FontReport, name: string): FontObject {
  const fonts = report.fonts.filter((f) => f.name === name);
  expect(fonts).toHaveLength(1);
  return fonts[0];
}

function expectNoAlerts(report: FontReport): void {
  expect(report.summary.alertCounts).toEqual({ danger: 0, warning: 0 });
  expect(report.fonts.flatMap((f) => f.warnings)).toEqual([]);
  expect(report.warnings).toEqual([]);
}

describePdf('poster-b.pdf', (load) => {
  it('reads the document metadata', async () => {
    const { document } = await load();
    expect(document).toMatchObject({ pageCount: 23, pdfVersion: '1.4', producer: 'Skia/PDF m156', title: 'poster-b.svg' });
    expect(document.creator).toMatch(/Edg\/156/);
    expect(document.creationDate).toBe('2026-01-01T10:15:32+00:00');
  });

  it('finds the same font objects as pdffonts', async () => {
    expect(rows(await load())).toEqual<Row[]>([
      [4, 'AAAAAA+NeoSansLTStd-Bold', 'Type3', 'type3', 39],
      [7, 'BAAAAA+NeoSansLTStd-Roman', 'Type3', 'type3', 66],
      [10, 'CAAAAA+NeoSansLTStd-Cn', 'Type3', 'type3', 14],
      [12, 'DAAAAA+NeoSansLTStd-BoldCn', 'Type3', 'type3', 2],
      [16, 'BAAAAA+NeoSansLTStd-Roman', 'Type3', 'type3', 28],
      [17, 'CAAAAA+NeoSansLTStd-Cn', 'Type3', 'type3', 14],
      [18, 'EAAAAA+IconsRegular', 'Type0', 'subset', 2184],
      [21, 'FAAAAA+IconsRegular', 'Type3', 'type3', 2],
    ]);
  });

  it('describes the embedded Icons subset', async () => {
    const font = only(await load(), 'EAAAAA+IconsRegular');
    expect(font).toMatchObject({ descendantSubtype: 'CIDFontType2', encoding: 'Identity-H', toUnicode: true });
    expect(font.program).toMatchObject({ stream: 'FontFile2', format: 'truetype', decodedSize: 17664, missingTables: [] });
    expect(font.program!.fsType).toMatchObject({ raw: 0, usage: 'installable' });
    expect(font.program!.names.copyright).toBe(GOOGLE_RED_HAT);
    expect(font.pages).toHaveLength(23);
  });

  it('takes Type 3 names from the FontDescriptor and finds page-specific fonts', async () => {
    const report = await load();
    const frutiger = report.fonts.find((f) => f.objectNumber === 4)!;
    expect(frutiger).toMatchObject({ nameSource: 'FontName', baseName: 'NeoSansLTStd-Bold', subsetPrefix: 'AAAAAA' });
    expect(only(report, 'FAAAAA+IconsRegular').pages).toEqual([2]);
  });

  it('groups duplicate objects and gives a clean verdict', async () => {
    const report = await load();
    expect(report.summary).toMatchObject({ fontCount: 6, objectCount: 8, counts: { subset: 1, full: 0, type3: 5, 'not-embedded': 0 } });
    expect(report.summary.verdict.headline).toBe('All fonts travel with the file');
    expect(report.summary.extraction).toBe(
      '1 subset font file, holding only the glyphs used here. The 5 Type 3 fonts contain no font file, only drawings of their glyphs.',
    );
    expectNoAlerts(report);
  });
});

describePdf('poster-c.pdf', (load) => {
  it('finds the Helvetica Type 3 fonts and the Transit Symbols subset', async () => {
    expect(rows(await load())).toEqual<Row[]>([
      [4, 'AAAAAA+Grotesk-Condensed', 'Type3', 'type3', 65],
      [5, 'BAAAAA+GroteskLTStd-Roman', 'Type3', 'type3', 20],
      [6, 'CAAAAA+GroteskLTStd-Bold', 'Type3', 'type3', 15],
      [7, 'DAAAAA+GroteskLT-Bold', 'Type3', 'type3', 45],
      [9, 'EAAAAA+GroteskLT', 'Type3', 'type3', 5],
      [10, 'AAAAAA+Grotesk-Condensed', 'Type3', 'type3', 23],
      [13, 'FAAAAA+TransitSymbols', 'Type0', 'subset', 141],
    ]);
  });

  it('reads fsType and copyright of Transit Symbols', async () => {
    const font = only(await load(), 'FAAAAA+TransitSymbols');
    expect(font.descendantSubtype).toBe('CIDFontType2');
    expect(font.program!.fsType).toMatchObject({ raw: 0, usage: 'installable' });
    expect(font.program!.names.copyright).toMatch(/^Copyright \(c\) Example Transit Company.*2005/);
    expect(font.program!.tables).toContain('hdmx');
  });

  it('lists the characters of each font from its ToUnicode map', async () => {
    const report = await load();
    const condensed = report.fonts.find((f) => f.objectNumber === 4)!;
    const codePoints = condensed.characters!.codePoints;
    // From the bfchar section of the map: space, ’, H, L, N, P, ', ç, à, ô, û.
    for (const cp of [0x20, 0x2019, 0x48, 0x4c, 0x4e, 0x50, 0x27, 0xe7, 0xe0, 0xf4, 0xfb]) expect(codePoints).toContain(cp);
    expect(condensed.characters!.truncated).toBe(false);
    expect(report.fonts.every((f) => f.characters && f.characters.codePoints.length > 0)).toBe(true);
  });

  it('has no alerts', async () => {
    const report = await load();
    expect(report.document.pageCount).toBe(1);
    expectNoAlerts(report);
  });
});

describePdf('poster-b2.pdf', (load) => {
  it('finds the NeoSans Type 3 fonts and both Icons subsets', async () => {
    expect(rows(await load())).toEqual<Row[]>([
      [4, 'AAAAAA+NeoSansLTStd-Bold', 'Type3', 'type3', 45],
      [7, 'BAAAAA+NeoSansLTStd-Roman', 'Type3', 'type3', 68],
      [10, 'CAAAAA+NeoSansLTStd-Cn', 'Type3', 'type3', 2],
      [12, 'DAAAAA+NeoSansLTStd-BoldCn', 'Type3', 'type3', 2],
      [14, 'CAAAAA+NeoSansLTStd-Cn', 'Type3', 'type3', 13],
      [15, 'EAAAAA+IconsRegular', 'Type0', 'subset', 2184],
      [16, 'FAAAAA+IconsSuperscriptRegular', 'Type0', 'subset', 39],
    ]);
  });

  it('reads fsType 0 for both CIDFontType2 subsets', async () => {
    const report = await load();
    for (const name of ['EAAAAA+IconsRegular', 'FAAAAA+IconsSuperscriptRegular']) {
      const font = only(report, name);
      expect(font.descendantSubtype).toBe('CIDFontType2');
      expect(font.program!.fsType!.raw).toBe(0);
      expect(font.program!.names.copyright).toBe(GOOGLE_RED_HAT);
    }
    expectNoAlerts(report);
  });
});
