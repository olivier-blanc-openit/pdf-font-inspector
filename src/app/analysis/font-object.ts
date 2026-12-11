import { decodePDFRawStream, PDFArray, PDFContext, PDFDict, PDFName, PDFNumber, PDFRawStream, PDFStream } from '@cantoo/pdf-lib';
import { errorMessage, latin1 } from './binary';
import { isCff, parseCff } from './cff';
import {
  Alert,
  EmbeddingCategory,
  FontFileKey,
  FontObject,
  FontProgram,
  ProgramFormat,
  ProgramNames,
} from './model';
import { dictOf, dictValue, nameOf, resolve } from './pdf-walk';
import { isSfnt, parseSfnt } from './sfnt';
import { cleanText } from './text';
import { parseToUnicode } from './tounicode';
import { isType1, parseType1 } from './type1';

/** Six uppercase letters and "+" (ISO 32000-1 §9.6.4). */
const SUBSET_PREFIX = /^([A-Z]{6})\+(.+)$/;

export function splitSubsetPrefix(name: string): { prefix: string | null; baseName: string } {
  const match = SUBSET_PREFIX.exec(name);
  return match ? { prefix: match[1], baseName: match[2] } : { prefix: null, baseName: name };
}

export const STANDARD_14 = new Set([
  'Times-Roman',
  'Times-Bold',
  'Times-Italic',
  'Times-BoldItalic',
  'Helvetica',
  'Helvetica-Bold',
  'Helvetica-Oblique',
  'Helvetica-BoldOblique',
  'Courier',
  'Courier-Bold',
  'Courier-Oblique',
  'Courier-BoldOblique',
  'Symbol',
  'ZapfDingbats',
]);

const STANDARD_SIMPLE_ENCODINGS = new Set(['WinAnsiEncoding', 'MacRomanEncoding', 'StandardEncoding', 'MacExpertEncoding', 'PDFDocEncoding']);
/** Predefined CMaps whose codes are Unicode values. */
const UNICODE_CMAP = /^Uni.+-(UCS2|UTF16|UTF8|UTF32)-[HV]$/;
const FONT_FILE_KEYS: readonly FontFileKey[] = ['FontFile', 'FontFile2', 'FontFile3'];

export interface FontObjectInput {
  readonly id: string;
  readonly objectNumber: number | null;
  readonly dict: PDFDict;
  /** 1-based page numbers. */
  readonly pages: number[];
}

/** Describes one font object. Never throws: problems become warnings. */
export function describeFont(context: PDFContext, input: FontObjectInput): FontObject {
  const { dict } = input;
  const warnings: string[] = [];
  const subtype = nameOf(context, dict, 'Subtype') ?? 'Unknown';

  let descendant: PDFDict | undefined;
  if (subtype === 'Type0') {
    const descendants = dictValue(context, dict, 'DescendantFonts');
    const first = descendants instanceof PDFArray && descendants.size() > 0 ? resolve(context, descendants.get(0)) : undefined;
    if (first instanceof PDFDict) descendant = first;
    else warnings.push('Type 0 font without a readable descendant font.');
  }
  const descriptor = dictOf(context, descendant ?? dict, 'FontDescriptor');

  const baseFont = nameOf(context, dict, 'BaseFont');
  const fontName = nameOf(context, descriptor, 'FontName');
  const rawName = baseFont ?? fontName;
  const name = rawName ? cleanText(rawName, 200) : `(unnamed font${input.objectNumber !== null ? `, object ${input.objectNumber}` : ''})`;
  const { prefix, baseName } = rawName ? splitSubsetPrefix(name) : { prefix: null, baseName: name };

  let program: FontProgram | null = null;
  for (const key of FONT_FILE_KEYS) {
    const value = dictValue(context, descriptor, key);
    if (value === undefined) continue;
    if (!(value instanceof PDFStream)) {
      warnings.push(`/${key} is not a stream.`);
      continue;
    }
    program = describeProgram(context, key, value, warnings);
    break;
  }

  let charProcs: number | null = null;
  if (subtype === 'Type3') {
    const procs = dictOf(context, dict, 'CharProcs');
    charProcs = procs ? procs.entries().length : 0;
  }

  let category: EmbeddingCategory;
  if (subtype === 'Type3') category = 'type3';
  else if (program) category = prefix ? 'subset' : 'full';
  else category = 'not-embedded';

  const encoding = describeEncoding(context, dict, subtype);
  const toUnicode = dictValue(context, dict, 'ToUnicode') instanceof PDFStream || nameOf(context, dict, 'ToUnicode') === 'Identity-H';
  let characters: FontObject['characters'] = null;
  const toUnicodeStream = dictValue(context, dict, 'ToUnicode');
  if (toUnicodeStream instanceof PDFStream) {
    try {
      const bytes =
        toUnicodeStream instanceof PDFRawStream ? decodePDFRawStream(toUnicodeStream).decode() : toUnicodeStream.getContents();
      characters = parseToUnicode(latin1(bytes));
    } catch (error) {
      warnings.push(`The ToUnicode map could not be read: ${errorMessage(error)}.`);
    }
  }
  const standard14 = subtype !== 'Type3' && subtype !== 'Type0' && STANDARD_14.has(baseName);

  const font = {
    id: input.id,
    objectNumber: input.objectNumber,
    name,
    baseName,
    subsetPrefix: prefix,
    nameSource: baseFont ? 'BaseFont' : fontName ? 'FontName' : 'none',
    subtype,
    descendantSubtype: descendant ? (nameOf(context, descendant, 'Subtype') ?? 'Unknown') : null,
    category,
    program,
    charProcs,
    glyphCount: program?.numGlyphs ?? charProcs,
    encoding,
    toUnicode,
    characters,
    standard14,
    pages: input.pages,
    warnings,
  } satisfies Omit<FontObject, 'alerts' | 'notes'>;
  return { ...font, alerts: alertsFor(font, context, dict), notes: notesFor(font) };
}

function describeProgram(context: PDFContext, key: FontFileKey, stream: PDFStream, warnings: string[]): FontProgram {
  const streamSubtype = key === 'FontFile3' ? (nameOf(context, stream.dict, 'Subtype') ?? null) : null;
  const storedSize = stream instanceof PDFRawStream ? stream.contents.length : stream.getContentsSize();
  const base = {
    stream: key,
    streamSubtype,
    storedSize,
    decodedSize: null as number | null,
    format: 'unknown' as ProgramFormat,
    fsType: null as FontProgram['fsType'],
    fsTypeSource: null as FontProgram['fsTypeSource'],
    names: {} as ProgramNames,
    numGlyphs: null as number | null,
    outlinedGlyphs: null as number | null,
    tables: null as string[] | null,
    missingTables: [] as string[],
    cidKeyed: false,
  };
  let bytes: Uint8Array;
  try {
    bytes = stream instanceof PDFRawStream ? decodePDFRawStream(stream).decode() : stream.getContents();
  } catch (error) {
    warnings.push(`The /${key} stream could not be decoded: ${errorMessage(error)}.`);
    return base;
  }
  base.decodedSize = bytes.length;
  try {
    if (isSfnt(bytes)) {
      const sfnt = parseSfnt(bytes);
      warnings.push(...sfnt.warnings);
      return {
        ...base,
        format: sfnt.flavor === 'cff' ? 'opentype-cff' : 'truetype',
        fsType: sfnt.fsType,
        fsTypeSource: sfnt.fsType ? 'OS/2' : null,
        names: { ...sfnt.names, notice: sfnt.cff?.notice, copyright: sfnt.names.copyright ?? sfnt.cff?.copyright },
        numGlyphs: sfnt.numGlyphs ?? sfnt.cff?.numGlyphs ?? null,
        outlinedGlyphs: sfnt.outlinedGlyphs,
        tables: sfnt.tables,
        missingTables: sfnt.missingTables,
        cidKeyed: sfnt.cff?.cidKeyed ?? false,
      };
    }
    if (isCff(bytes) || streamSubtype === 'Type1C' || streamSubtype === 'CIDFontType0C') {
      const cff = parseCff(bytes);
      return {
        ...base,
        format: 'cff',
        names: { notice: cff.notice, copyright: cff.copyright, fullName: cff.fullName, family: cff.familyName, postscriptName: cff.fontName },
        numGlyphs: cff.numGlyphs,
        cidKeyed: cff.cidKeyed,
      };
    }
    if (isType1(bytes) || key === 'FontFile') {
      const length1 = dictValue(context, stream.dict, 'Length1');
      const type1 = parseType1(bytes, length1 instanceof PDFNumber ? length1.asNumber() : undefined);
      return {
        ...base,
        format: 'type1',
        fsType: type1.fsType,
        fsTypeSource: type1.fsType ? 'Type 1 FontInfo' : null,
        names: { notice: type1.notice, copyright: type1.copyright, fullName: type1.fullName, family: type1.familyName, postscriptName: type1.fontName },
      };
    }
    warnings.push(`The /${key} program has an unrecognized format.`);
  } catch (error) {
    warnings.push(`The /${key} program could not be read: ${errorMessage(error)}.`);
  }
  return base;
}

function describeEncoding(context: PDFContext, dict: PDFDict, subtype: string): string {
  const value = dictValue(context, dict, 'Encoding');
  if (value instanceof PDFName) return cleanText(value.decodeText(), 100);
  if (value instanceof PDFStream) {
    const cmapName = nameOf(context, value.dict, 'CMapName');
    return cmapName ? `Embedded CMap (${cleanText(cmapName, 100)})` : 'Embedded CMap';
  }
  if (value instanceof PDFDict) {
    const base = nameOf(context, value, 'BaseEncoding');
    const differences = dictValue(context, value, 'Differences') instanceof PDFArray;
    if (base && differences) return `${cleanText(base, 100)} + Differences`;
    if (base) return cleanText(base, 100);
    return differences ? 'Custom (Differences)' : 'Custom';
  }
  return subtype === 'Type0' ? 'None' : 'Built-in (font program)';
}

/** Whether text drawn with this font can be mapped to Unicode without a ToUnicode CMap. */
function hasImplicitUnicode(context: PDFContext, dict: PDFDict, subtype: string): boolean {
  const encoding = dictValue(context, dict, 'Encoding');
  if (subtype === 'Type3') return false;
  if (subtype === 'Type0') return encoding instanceof PDFName && UNICODE_CMAP.test(encoding.decodeText());
  if (encoding instanceof PDFName) return STANDARD_SIMPLE_ENCODINGS.has(encoding.decodeText());
  // An encoding dictionary maps codes to glyph names, which viewers usually map to Unicode.
  return encoding instanceof PDFDict;
}

type FontFacts = Omit<FontObject, 'alerts' | 'notes'>;

function alertsFor(font: FontFacts, context: PDFContext, dict: PDFDict): Alert[] {
  const alerts: Alert[] = [];
  const fsType = font.program?.fsType;
  if (font.program && fsType?.usage === 'restricted') {
    alerts.push({
      code: 'restricted-embedded',
      severity: 'danger',
      message: 'The font license forbids embedding (fsType 2, restricted license), yet the font is embedded.',
    });
  }
  if (font.category === 'not-embedded') {
    alerts.push({
      code: 'not-embedded',
      severity: 'warning',
      message: font.standard14
        ? 'Not embedded. This is one of the 14 standard PDF fonts: each viewer substitutes its own version.'
        : 'Not embedded. The text renders with whatever font the reader has installed, or a substitute.',
    });
  }
  if (font.category === 'subset' && fsType?.noSubsetting) {
    alerts.push({
      code: 'subset-forbidden',
      severity: 'warning',
      message: 'Embedded as a subset although the font forbids subsetting (fsType bit 0x0100).',
    });
  }
  if (!font.toUnicode && !hasImplicitUnicode(context, dict, font.subtype)) {
    alerts.push({
      code: 'no-tounicode',
      severity: 'warning',
      message:
        font.subtype === 'Type3'
          ? 'No ToUnicode map: text drawn with this Type 3 font cannot be copied, searched or read aloud reliably.'
          : 'No ToUnicode map: text in this font cannot be copied, searched or read aloud reliably.',
    });
  }
  return alerts;
}

function notesFor(font: FontFacts): string[] {
  const notes: string[] = [];
  const program = font.program;
  if (font.category === 'type3') {
    notes.push(
      `Type 3 font: ${font.charProcs ?? 0} glyph${font.charProcs === 1 ? ' is' : 's are'} drawn as vector procedures. There is no font program to extract, so no fsType or copyright.`,
    );
  }
  if (program?.tables) {
    if (program.missingTables.includes('OS/2')) {
      notes.push('The embedded program has no OS/2 table, so its embedding permissions (fsType) are unknown. Subsets often drop it.');
    }
    if (program.missingTables.includes('name')) {
      notes.push('The embedded program has no name table: no copyright or license text is available.');
    }
  } else if (program?.format === 'cff') {
    notes.push('Bare CFF program: CFF has no OS/2 table, so embedding permissions (fsType) are not recorded.');
  } else if (program?.format === 'type1' && !program.fsType) {
    notes.push('Type 1 program without the optional /FSType key: embedding permissions are not recorded.');
  }
  if (font.subsetPrefix && font.category === 'not-embedded') {
    notes.push('The name has a subset prefix but no program is embedded.');
  }
  if (font.pages.length === 0) {
    notes.push('Not attached to any page: declared outside the page tree (for example form-field defaults) or unused.');
  }
  return notes;
}
