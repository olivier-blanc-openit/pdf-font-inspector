/**
 * Integration tests on real PDFs that are NOT versioned (they may belong to
 * clients). The PDFs and their expected results live in a private folder:
 * test/fixtures/private/ (git-ignored), or the folder PDF_FIXTURES_DIR points to.
 * Everything is skipped when that folder has no expectations.json.
 * Format: test/fixtures/README.md.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyzePdf } from './analyze-pdf';
import { DocumentInfo, FontObject, FontProgram, FontReport, ReportSummary } from './model';

/** [object number, name, subtype, category, glyph count] */
type Row = [number, string, string, FontObject['category'], number];

interface FontExpectation {
  /** Selects the font: by full name (must be unique), or by object number. */
  readonly name?: string;
  readonly objectNumber?: number;
  readonly match?: Partial<FontObject>;
  readonly program?: Partial<FontProgram>;
  readonly fsType?: number;
  readonly copyright?: string;
  readonly copyrightPattern?: string;
  readonly pages?: number[];
  readonly pageCount?: number;
  readonly tablesInclude?: string[];
  readonly charactersInclude?: number[];
}

interface FileExpectation {
  readonly file: string;
  readonly document?: Partial<DocumentInfo>;
  readonly creatorPattern?: string;
  readonly rows?: Row[];
  readonly summary?: Partial<ReportSummary>;
  readonly verdict?: string;
  readonly noAlerts?: boolean;
  readonly allFontsHaveCharacters?: boolean;
  readonly fonts?: FontExpectation[];
}

const FIXTURES = process.env['PDF_FIXTURES_DIR'] ?? resolve(__dirname, '../../../test/fixtures/private');
const EXPECTATIONS = join(FIXTURES, 'expectations.json');
const files: FileExpectation[] = existsSync(EXPECTATIONS) ? JSON.parse(readFileSync(EXPECTATIONS, 'utf8')).files : [];

function rows(report: FontReport): Row[] {
  return report.fonts.map((f) => [f.objectNumber!, f.name, f.subtype, f.category, f.glyphCount!]);
}

function select(report: FontReport, expected: FontExpectation): FontObject {
  const fonts = report.fonts.filter((f) =>
    expected.name !== undefined ? f.name === expected.name : f.objectNumber === expected.objectNumber,
  );
  expect(fonts).toHaveLength(1);
  return fonts[0];
}

describe.skipIf(files.length === 0)('reference PDFs (private fixtures)', () => {
  for (const expected of files) {
    const path = join(FIXTURES, expected.file);
    let cached: Promise<FontReport> | undefined;
    const load = () => (cached ??= analyzePdf(readFileSync(path), { fileName: expected.file }));

    describe.skipIf(!existsSync(path))(expected.file, () => {
      it('reads the document metadata', async () => {
        const { document } = await load();
        if (expected.document) expect(document).toMatchObject(expected.document);
        if (expected.creatorPattern) expect(document.creator).toMatch(new RegExp(expected.creatorPattern));
      });

      it('finds the expected font objects (same as pdffonts)', async () => {
        if (expected.rows) expect(rows(await load())).toEqual(expected.rows);
      });

      it('summarizes and alerts as expected', async () => {
        const report = await load();
        if (expected.summary) expect(report.summary).toMatchObject(expected.summary);
        if (expected.verdict) expect(report.summary.verdict.headline).toBe(expected.verdict);
        if (expected.noAlerts) {
          expect(report.summary.alertCounts).toEqual({ danger: 0, warning: 0 });
          expect(report.fonts.flatMap((f) => f.warnings)).toEqual([]);
          expect(report.warnings).toEqual([]);
        }
        if (expected.allFontsHaveCharacters) {
          expect(report.fonts.every((f) => f.characters && f.characters.codePoints.length > 0)).toBe(true);
        }
      });

      for (const fontExpectation of expected.fonts ?? []) {
        it(`describes ${fontExpectation.name ?? `object ${fontExpectation.objectNumber}`}`, async () => {
          const font = select(await load(), fontExpectation);
          if (fontExpectation.match) expect(font).toMatchObject(fontExpectation.match);
          if (fontExpectation.program) expect(font.program).toMatchObject(fontExpectation.program);
          if (fontExpectation.fsType !== undefined) expect(font.program!.fsType!.raw).toBe(fontExpectation.fsType);
          if (fontExpectation.copyright) expect(font.program!.names.copyright).toBe(fontExpectation.copyright);
          if (fontExpectation.copyrightPattern) {
            expect(font.program!.names.copyright).toMatch(new RegExp(fontExpectation.copyrightPattern));
          }
          if (fontExpectation.pages) expect(font.pages).toEqual(fontExpectation.pages);
          if (fontExpectation.pageCount !== undefined) expect(font.pages).toHaveLength(fontExpectation.pageCount);
          for (const table of fontExpectation.tablesInclude ?? []) expect(font.program!.tables).toContain(table);
          for (const cp of fontExpectation.charactersInclude ?? []) expect(font.characters!.codePoints).toContain(cp);
        });
      }
    });
  }
});
