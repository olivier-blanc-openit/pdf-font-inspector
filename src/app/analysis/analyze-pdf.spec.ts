import { PDFContext, PDFDocument, PDFName, PDFPage, PDFRef, PDFString, StandardFonts } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { ascii, buildCff, buildSfnt, maxpTable, nameTable, os2Table, windowsName } from '../../../test/helpers/font-builders';
import { analyzePdf } from './analyze-pdf';
import { AnalysisError, FontObject } from './model';
import { formatPageRanges, groupFonts, summarize } from './summary';

function setResources(context: PDFContext, page: PDFPage, resources: Record<string, unknown>): void {
  page.node.set(PDFName.of('Resources'), context.obj(resources as never));
}

function type3Font(context: PDFContext, glyphs: number): PDFRef {
  const charProcs: Record<string, PDFRef> = {};
  for (let i = 0; i < glyphs; i++) charProcs[`g${i}`] = context.register(context.stream('0 0 m 1 1 l S'));
  return context.register(
    context.obj({
      Type: 'Font',
      Subtype: 'Type3',
      FontBBox: [0, 0, 1000, 1000],
      FontMatrix: [0.001, 0, 0, 0.001, 0, 0],
      CharProcs: charProcs,
      Encoding: { Type: 'Encoding', Differences: [0, ...Object.keys(charProcs)] },
      FirstChar: 0,
      LastChar: glyphs - 1,
      Widths: new Array(glyphs).fill(500),
    }),
  );
}

function descriptor(context: PDFContext, fontName: string, file: Record<string, PDFRef>): PDFRef {
  return context.register(context.obj({ Type: 'FontDescriptor', FontName: fontName, Flags: 32, ...file }));
}

/** Builds a PDF covering the main storage cases. */
async function samplePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const context = doc.context;
  doc.setTitle('Sample\u0007 report');
  doc.setProducer('font-builders');
  const page1 = doc.addPage();
  const page2 = doc.addPage();
  doc.addPage(); // page 3: no fonts

  // Page 1: a standard 14 font (not embedded), a Type 3 font, and a font used only by an annotation.
  const helvetica = await doc.embedFont(StandardFonts.Helvetica);
  page1.drawText('Hello', { font: helvetica });
  await doc.flush();
  const helveticaRef = (page1.node.Resources()!.lookup(PDFName.of('Font')) as never as { entries(): [PDFName, PDFRef][] })
    .entries()[0][1];

  const annotFont = context.register(context.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Courier', Encoding: 'WinAnsiEncoding' }));
  const appearance = context.register(
    context.stream('BT /FA 10 Tf (x) Tj ET', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 10, 10], Resources: { Font: { FA: annotFont } } }),
  );
  const annot = context.register(context.obj({ Type: 'Annot', Subtype: 'FreeText', Rect: [0, 0, 10, 10], AP: { N: appearance } }));
  page1.node.set(PDFName.of('Annots'), context.obj([annot]));
  setResources(context, page1, { Font: { F1: helveticaRef, F3: type3Font(context, 3) } });

  // Page 2: a restricted, no-subsetting TrueType subset (Type 0) inside a form XObject, plus CFF and Type 1 programs.
  const sfnt = buildSfnt({
    'OS/2': os2Table(0x0102),
    name: nameTable([windowsName(0, 'Copyright Example'), windowsName(13, 'Commercial license')]),
    maxp: maxpTable(10),
    cmap: [0, 0],
    post: [0, 3, 0, 0],
  });
  const fontFile2 = context.register(context.flateStream(sfnt, { Length1: sfnt.length }));
  const cidFont = context.register(
    context.obj({
      Type: 'Font',
      Subtype: 'CIDFontType2',
      BaseFont: 'ABCDEF+Restricted',
      CIDSystemInfo: { Registry: PDFString.of('Adobe'), Ordering: PDFString.of('Identity'), Supplement: 0 },
      FontDescriptor: descriptor(context, 'ABCDEF+Restricted', { FontFile2: fontFile2 }),
    }),
  );
  const type0 = context.register(
    context.obj({ Type: 'Font', Subtype: 'Type0', BaseFont: 'ABCDEF+Restricted', Encoding: 'Identity-H', DescendantFonts: [cidFont] }),
  );
  const form = context.register(
    context.stream('BT /T0 12 Tf <0001> Tj ET', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 100, 100], Resources: { Font: { T0: type0 } } }),
  );

  const cff = buildCff({ fontName: 'GHIJKL+Bare', notice: 'Bare CFF notice', copyright: 'Bare CFF copyright', glyphs: 4 });
  const fontFile3 = context.register(context.flateStream(cff, { Subtype: 'Type1C' }));
  const cffFont = context.register(
    context.obj({
      Type: 'Font',
      Subtype: 'Type1',
      BaseFont: 'GHIJKL+Bare',
      Encoding: 'WinAnsiEncoding',
      ToUnicode: context.register(context.stream('')),
      FontDescriptor: descriptor(context, 'GHIJKL+Bare', { FontFile3: fontFile3 }),
    }),
  );

  const type1Text = '%!PS-AdobeFont-1.0: Full\n/Notice (Type 1 notice) readonly def\n/FontName /Full def\ncurrentfile eexec\n';
  const fontFile = context.register(context.stream(Uint8Array.from([...ascii(type1Text), 1, 2, 3]), { Length1: type1Text.length, Length2: 3, Length3: 0 }));
  const type1Font = context.register(
    context.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Full', FontDescriptor: descriptor(context, 'Full', { FontFile: fontFile }) }),
  );
  setResources(context, page2, { XObject: { X1: form }, Font: { C1: cffFont, P1: type1Font } });

  // A font declared only in the AcroForm default resources.
  const formFont = context.register(context.obj({ Type: 'Font', Subtype: 'TrueType', BaseFont: 'Arial', Encoding: 'WinAnsiEncoding' }));
  doc.catalog.set(PDFName.of('AcroForm'), context.obj({ Fields: [], DR: { Font: { Helv: formFont } } }));

  return doc.save({ useObjectStreams: true });
}

function byName(fonts: FontObject[], name: string): FontObject {
  const font = fonts.find((f) => f.name === name);
  if (!font) throw new Error(`font ${name} not found in ${fonts.map((f) => f.name).join(', ')}`);
  return font;
}

describe('analyzePdf', async () => {
  const bytes = await samplePdf();
  const report = await analyzePdf(bytes, { fileName: 'sample.pdf' });

  it('reads the document metadata', () => {
    expect(report.document).toMatchObject({
      fileName: 'sample.pdf',
      fileSize: bytes.length,
      pageCount: 3,
      title: 'Sample report',
      producer: 'font-builders',
    });
    expect(report.document.pdfVersion).toMatch(/^1\.\d$/);
    expect(report.warnings).toEqual([]);
  });

  it('lists every top-level font object, through object streams', () => {
    const type3 = report.fonts.find((f) => f.subtype === 'Type3')!;
    expect(type3.name).toBe(`(unnamed font, object ${type3.objectNumber})`);
    expect(type3.nameSource).toBe('none');
    expect(report.fonts.filter((f) => f !== type3).map((f) => f.name).sort()).toEqual(
      ['ABCDEF+Restricted', 'Arial', 'Courier', 'Full', 'GHIJKL+Bare', 'Helvetica'],
    );
    expect(report.summary.objectCount).toBe(7);
  });

  it('describes a non-embedded standard font', () => {
    const font = byName(report.fonts, 'Helvetica');
    expect(font).toMatchObject({ subtype: 'Type1', category: 'not-embedded', standard14: true, encoding: 'WinAnsiEncoding', pages: [1] });
    expect(font.alerts.map((a) => a.code)).toEqual(['not-embedded']);
  });

  it('describes a Type 3 font', () => {
    const font = report.fonts.find((f) => f.subtype === 'Type3')!;
    expect(font).toMatchObject({ category: 'type3', charProcs: 3, glyphCount: 3, encoding: 'Custom (Differences)', program: null });
    expect(font.alerts.map((a) => a.code)).toEqual(['no-tounicode']);
    expect(font.notes[0]).toMatch(/3 glyphs are drawn as vector procedures/);
  });

  it('describes a restricted TrueType subset reached through a form XObject', () => {
    const font = byName(report.fonts, 'ABCDEF+Restricted');
    expect(font).toMatchObject({
      subtype: 'Type0',
      descendantSubtype: 'CIDFontType2',
      subsetPrefix: 'ABCDEF',
      baseName: 'Restricted',
      category: 'subset',
      encoding: 'Identity-H',
      toUnicode: false,
      pages: [2],
    });
    expect(font.program).toMatchObject({
      stream: 'FontFile2',
      format: 'truetype',
      decodedSize: expect.any(Number),
      fsTypeSource: 'OS/2',
      names: { copyright: 'Copyright Example', license: 'Commercial license' },
      numGlyphs: 10,
      missingTables: [],
    });
    expect(font.program!.storedSize).toBeLessThan(font.program!.decodedSize!);
    expect(font.program!.fsType).toMatchObject({ usage: 'restricted', noSubsetting: true });
    expect(font.alerts.map((a) => [a.code, a.severity])).toEqual([
      ['restricted-embedded', 'danger'],
      ['subset-forbidden', 'warning'],
      ['no-tounicode', 'warning'],
    ]);
  });

  it('describes a bare CFF program', () => {
    const font = byName(report.fonts, 'GHIJKL+Bare');
    expect(font).toMatchObject({ category: 'subset', toUnicode: true, alerts: [] });
    expect(font.program).toMatchObject({
      stream: 'FontFile3',
      streamSubtype: 'Type1C',
      format: 'cff',
      fsType: null,
      names: { notice: 'Bare CFF notice', copyright: 'Bare CFF copyright' },
      numGlyphs: 4,
    });
    expect(font.notes.join(' ')).toMatch(/CFF has no OS\/2 table/);
  });

  it('describes a fully embedded Type 1 program', () => {
    const font = byName(report.fonts, 'Full');
    expect(font).toMatchObject({ category: 'full', encoding: 'Built-in (font program)' });
    expect(font.program).toMatchObject({ stream: 'FontFile', format: 'type1', names: { notice: 'Type 1 notice', postscriptName: 'Full' } });
  });

  it('attributes fonts of annotation appearances to their page', () => {
    expect(byName(report.fonts, 'Courier').pages).toEqual([1]);
  });

  it('lists fonts outside the page tree as not attached', () => {
    const font = byName(report.fonts, 'Arial');
    expect(font.pages).toEqual([]);
    expect(font.notes.join(' ')).toMatch(/Not attached to any page/);
  });

  it('summarizes the report', () => {
    expect(report.summary.counts).toEqual({ subset: 2, full: 1, type3: 1, 'not-embedded': 3 });
    expect(report.summary.verdict).toMatchObject({ tone: 'danger', headline: '1 font with a restricted license is embedded' });
    expect(report.summary.extraction).toBe(
      '1 complete font file; 2 subset font files, holding only the glyphs used here. The Type 3 font contains no font file, only drawings of its glyphs.',
    );
  });

  it('serializes to JSON (the worker posts it as a structured clone)', () => {
    expect(JSON.parse(JSON.stringify(report))).toEqual(report);
  });
});

describe('analyzePdf errors', () => {
  async function failure(bytes: Uint8Array): Promise<AnalysisError> {
    try {
      await analyzePdf(bytes);
    } catch (error) {
      if (error instanceof AnalysisError) return error;
      throw error;
    }
    throw new Error('expected an AnalysisError');
  }

  it('rejects a file without a PDF header', async () => {
    expect((await failure(Uint8Array.from(ascii('GIF89a')))).code).toBe('not-pdf');
  });

  it('rejects an encrypted PDF', async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    doc.encrypt({ userPassword: '', ownerPassword: 'owner' });
    expect((await failure(await doc.save())).code).toBe('encrypted');
  });

  it('rejects a PDF without any object', async () => {
    expect((await failure(Uint8Array.from(ascii('%PDF-1.7\ngarbage\n%%EOF')))).code).toBe('corrupted');
  });

  it('lists the fonts of a truncated PDF without catalog', async () => {
    const pdf = '%PDF-1.7\n1 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman >>\nendobj\n2 0 obj\n<< /Len';
    const report = await analyzePdf(Uint8Array.from(ascii(pdf)));
    expect(report.fonts.map((f) => [f.name, f.category, f.pages])).toEqual([['Times-Roman', 'not-embedded', []]]);
    expect(report.document.pageCount).toBe(0);
    expect(report.warnings[0]).toMatch(/catalog is missing/);
  });

  it('reports an empty document', async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    const report = await analyzePdf(await doc.save());
    expect(report.fonts).toEqual([]);
    expect(report.summary.verdict).toMatchObject({ tone: 'neutral', headline: 'No fonts found' });
  });
});

describe('summary helpers', () => {
  it('formats page ranges', () => {
    expect(formatPageRanges([7, 1, 2, 3, 3, 5])).toBe('1–3, 5, 7');
    expect(formatPageRanges([])).toBe('');
  });

  it('builds verdicts and extraction sentences for embedded-only documents', () => {
    const font = (name: string, category: FontObject['category']): FontObject =>
      ({ name, baseName: name, subtype: 'Type3', descendantSubtype: null, category, alerts: [], pages: [1] }) as never;
    const type3Only = summarize(groupFonts([font('A', 'type3'), font('A', 'type3')]), 2);
    expect(type3Only.verdict).toMatchObject({ tone: 'ok', headline: 'All fonts travel with the file' });
    expect(type3Only.extraction).toBe('No font file. The Type 3 font contains no font file, only drawings of its glyphs.');
    const mixed = summarize(groupFonts([font('A', 'subset'), font('B', 'type3'), font('C', 'type3')]), 3);
    expect(mixed.extraction).toBe(
      '1 subset font file, holding only the glyphs used here. The 2 Type 3 fonts contain no font file, only drawings of their glyphs.',
    );
    const missing = summarize(groupFonts([font('A', 'not-embedded'), font('B', 'full')]), 2);
    expect(missing.verdict).toMatchObject({ tone: 'warning', headline: '1 font is not embedded' });
    expect(missing.extraction).toBe('1 complete font file.');
  });

  it('groups objects sharing a name, type and category', () => {
    const groups = groupFonts([
      { name: 'X', baseName: 'X', subtype: 'Type3', descendantSubtype: null, category: 'type3', alerts: [], pages: [2] },
      { name: 'X', baseName: 'X', subtype: 'Type3', descendantSubtype: null, category: 'type3', alerts: [], pages: [1] },
    ] as never);
    expect(groups).toHaveLength(1);
    expect(groups[0].objects).toHaveLength(2);
    expect(groups[0].pages).toEqual([1, 2]);
  });
});
