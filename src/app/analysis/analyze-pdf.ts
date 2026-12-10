import { ParseSpeeds, PDFContext, PDFDict, PDFDocument, PDFHexString, PDFName, PDFObject, PDFRef, PDFString } from '@cantoo/pdf-lib';
import { errorMessage, latin1 } from './binary';
import { describeFont, FontObjectInput } from './font-object';
import { AnalysisError, DocumentInfo, FontObject, FontReport } from './model';
import { dictOf, dictValue, FontUsageWalker, listPages, nameOf, refId, resolve } from './pdf-walk';
import { groupFonts, summarize } from './summary';
import { cleanOptional, parsePdfDate } from './text';

export interface AnalyzeOptions {
  readonly fileName?: string;
}

const DESCENDANT_SUBTYPES = new Set(['CIDFontType0', 'CIDFontType2']);

/**
 * Pure analysis: PDF bytes → font report. Runs in a worker in the app and
 * in Node in the tests. Throws {@link AnalysisError} when the file cannot be
 * analyzed at all.
 */
export async function analyzePdf(bytes: Uint8Array, options: AnalyzeOptions = {}): Promise<FontReport> {
  const head = latin1(bytes.subarray(0, 1024));
  const headerMatch = /%PDF-(\d+\.\d+)/.exec(head);
  if (!head.includes('%PDF-')) {
    throw new AnalysisError('not-pdf', 'This file is not a PDF: it has no "%PDF-" header.');
  }

  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, {
      ignoreEncryption: true,
      updateMetadata: false,
      throwOnInvalidObject: false,
      parseSpeed: ParseSpeeds.Fastest,
    });
  } catch (error) {
    throw new AnalysisError('corrupted', `The PDF could not be read: ${errorMessage(error)}.`);
  }
  const context = doc.context;
  if (doc.isEncrypted || context.trailerInfo.Encrypt) {
    throw new AnalysisError(
      'encrypted',
      'This PDF is encrypted. Its font programs cannot be read without decrypting it first.',
    );
  }
  if (context.enumerateIndirectObjects().length === 0) {
    throw new AnalysisError('corrupted', 'The PDF could not be read: no objects were found.');
  }

  const warnings: string[] = [];
  const catalog = findCatalog(context);
  if (!catalog) {
    warnings.push('The document catalog is missing (the file may be truncated): fonts are listed without their pages.');
  }
  const pages = catalog ? listPages(context, catalog) : [];
  if (catalog && pages.length === 0) warnings.push('No pages were found in the page tree.');

  const walker = new FontUsageWalker(context);
  pages.forEach((page, index) => {
    try {
      walker.walkPage(page, index);
    } catch (error) {
      warnings.push(`Page ${index + 1} could not be fully inspected: ${errorMessage(error)}.`);
    }
  });
  const formFonts = dictOf(context, dictOf(context, catalog, 'AcroForm'), 'DR');
  for (const [, value] of dictOf(context, formFonts, 'Font')?.entries() ?? []) walker.recordUnattached(value);

  const inputs = collectFonts(context, walker);
  const fonts: FontObject[] = inputs.map((input) => describeFont(context, input));
  const groups = groupFonts(fonts);

  return {
    schemaVersion: 1,
    document: documentInfo(context, catalog, headerMatch?.[1] ?? null, pages.length, bytes.length, options.fileName),
    fonts,
    groups,
    summary: summarize(groups, fonts.length),
    warnings,
  };
}

/** The trailer's /Root, or else the first /Type /Catalog object (truncated files lose their trailer). */
function findCatalog(context: PDFContext): PDFDict | undefined {
  const root = resolve(context, context.trailerInfo.Root);
  if (root instanceof PDFDict) return root;
  for (const [, object] of context.enumerateIndirectObjects()) {
    if (object instanceof PDFDict && nameOf(context, object, 'Type') === 'Catalog') return object;
  }
  return undefined;
}

/** Every top-level font object: indirect /Type /Font dictionaries plus fonts reached from pages. */
function collectFonts(context: PDFContext, walker: FontUsageWalker): FontObjectInput[] {
  const byId = new Map<string, { ref: PDFRef | null; dict: PDFDict }>();
  for (const [ref, object] of context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFDict)) continue;
    if (nameOf(context, object, 'Type') !== 'Font') continue;
    if (DESCENDANT_SUBTYPES.has(nameOf(context, object, 'Subtype') ?? '')) continue;
    byId.set(refId(ref), { ref, dict: object });
  }
  for (const font of walker.reached.values()) {
    if (byId.has(font.id)) continue;
    if (DESCENDANT_SUBTYPES.has(nameOf(context, font.dict, 'Subtype') ?? '')) continue;
    byId.set(font.id, { ref: font.ref, dict: font.dict });
  }
  return [...byId.entries()]
    .map(([id, { ref, dict }]) => ({
      id,
      objectNumber: ref ? ref.objectNumber : null,
      dict,
      pages: [...(walker.usage.get(id) ?? [])].sort((a, b) => a - b).map((i) => i + 1),
    }))
    .sort((a, b) => (a.objectNumber ?? Infinity) - (b.objectNumber ?? Infinity) || a.id.localeCompare(b.id));
}

function text(context: PDFContext, dict: PDFDict | undefined, key: string): string | undefined {
  const value = dictValue(context, dict, key);
  if (value instanceof PDFString || value instanceof PDFHexString) return cleanOptional(value.decodeText());
  if (value instanceof PDFName) return cleanOptional(value.decodeText());
  return undefined;
}

function documentInfo(
  context: PDFContext,
  catalog: PDFDict | undefined,
  headerVersion: string | null,
  pageCount: number,
  fileSize: number,
  fileName: string | undefined,
): DocumentInfo {
  const infoObject: PDFObject | undefined = resolve(context, context.trailerInfo.Info);
  const info = infoObject instanceof PDFDict ? infoObject : undefined;
  const catalogVersion = nameOf(context, catalog, 'Version');
  let pdfVersion = headerVersion;
  if (catalogVersion && /^\d+\.\d+$/.test(catalogVersion) && (!pdfVersion || Number(catalogVersion) > Number(pdfVersion))) {
    pdfVersion = catalogVersion;
  }
  return {
    fileName: cleanOptional(fileName, 300) ?? null,
    fileSize,
    pdfVersion,
    pageCount,
    title: text(context, info, 'Title'),
    author: text(context, info, 'Author'),
    subject: text(context, info, 'Subject'),
    keywords: text(context, info, 'Keywords'),
    creator: text(context, info, 'Creator'),
    producer: text(context, info, 'Producer'),
    creationDate: parsePdfDate(text(context, info, 'CreationDate')),
    modDate: parsePdfDate(text(context, info, 'ModDate')),
  };
}
