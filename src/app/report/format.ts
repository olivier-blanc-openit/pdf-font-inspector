import { describeFsType } from '../analysis/fstype';
import { EmbeddingCategory, FontObject, FontProgram, ProgramFormat } from '../analysis/model';

export { formatPageRanges } from '../analysis/summary';

const NUMBER = new Intl.NumberFormat('en');

export function formatNumber(value: number): string {
  return NUMBER.format(value);
}

/** 1536 → "1.5 KB" (binary multiples, as file managers show them). */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${NUMBER.format(bytes)} ${bytes === 1 ? 'byte' : 'bytes'}`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value < 10 ? 1 : 0)} ${units[unit]}`;
}

/** "2026-01-01T10:15:32+00:00" → "2026-01-01 10:15:32 (UTC+00:00)". */
export function formatPdfDate(iso: string | undefined): string | undefined {
  if (!iso) return undefined;
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})(Z|[+-]\d{2}:\d{2})?$/.exec(iso);
  if (!match) return iso;
  const [, date, time, zone] = match;
  if (!zone) return `${date} ${time}`;
  return `${date} ${time} (UTC${zone === 'Z' ? '' : zone})`;
}

export const CATEGORY_LABELS: Record<EmbeddingCategory, string> = {
  subset: 'Subset',
  full: 'Fully embedded',
  type3: 'Type 3',
  'not-embedded': 'Not embedded',
};

export const CATEGORY_PLURAL_LABELS: Record<EmbeddingCategory, string> = {
  subset: 'Subsets',
  full: 'Fully embedded',
  type3: 'Type 3',
  'not-embedded': 'Not embedded',
};

const FORMAT_LABELS: Record<ProgramFormat, string> = {
  truetype: 'TrueType',
  'opentype-cff': 'OpenType (CFF outlines)',
  cff: 'CFF (Compact Font Format)',
  type1: 'Type 1 (PostScript)',
  unknown: 'Unrecognized format',
};

/** "Type 0 / CIDFontType2" */
export function pdfTypeLabel(font: Pick<FontObject, 'subtype' | 'descendantSubtype'>): string {
  const subtype = font.subtype.replace(/^Type(\d)$/, 'Type $1');
  return font.descendantSubtype ? `${subtype} / ${font.descendantSubtype}` : subtype;
}

/** Where the program is stored: "FontFile2 · TrueType", "FontFile3 /Type1C · CFF…". */
export function programLabel(program: FontProgram): string {
  const stream = program.streamSubtype ? `${program.stream} /${program.streamSubtype}` : program.stream;
  return `${stream} · ${FORMAT_LABELS[program.format]}`;
}

export function storageLabel(font: FontObject): string {
  switch (font.category) {
    case 'type3':
      return 'Glyphs drawn as vector procedures, no font program';
    case 'not-embedded':
      return 'No font program in the file';
    default:
      return font.program ? programLabel(font.program) : '—';
  }
}

/** Embedding permissions, or why they are unknown. */
export function fsTypeLabel(font: FontObject): string {
  const program = font.program;
  if (font.category === 'type3') return 'Not applicable (no font program)';
  if (!program) return 'Unknown (font not embedded)';
  if (program.fsType) {
    const source = program.fsTypeSource === 'Type 1 FontInfo' ? ' (from the Type 1 /FSType key)' : '';
    return describeFsType(program.fsType) + source;
  }
  if (program.format === 'cff') return 'Not recorded (CFF has no OS/2 table)';
  if (program.format === 'type1') return 'Not recorded (Type 1 program without /FSType)';
  if (program.tables && program.missingTables.includes('OS/2')) return 'Unknown (no OS/2 table in the embedded program)';
  return 'Unknown';
}

export function glyphLabel(font: FontObject): string {
  if (font.category === 'type3') return `${formatNumber(font.charProcs ?? 0)} glyph procedures`;
  const program = font.program;
  if (!program || program.numGlyphs === null) return '—';
  const total = `${formatNumber(program.numGlyphs)} ${program.numGlyphs === 1 ? 'glyph' : 'glyphs'}`;
  if (program.outlinedGlyphs !== null && program.outlinedGlyphs < program.numGlyphs) {
    return `${total}, ${formatNumber(program.outlinedGlyphs)} with outlines`;
  }
  return total;
}

export function sizeLabel(program: FontProgram | null): string {
  if (!program) return '—';
  if (program.decodedSize === null) return `${formatBytes(program.storedSize)} stored (could not be decoded)`;
  if (program.decodedSize === program.storedSize) return formatBytes(program.decodedSize);
  return `${formatBytes(program.decodedSize)} (${formatBytes(program.storedSize)} compressed)`;
}
