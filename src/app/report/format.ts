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

/** "2184 glyphs (2 drawn, 2182 empty slots)": subsets often keep the original glyph numbers. */
export function glyphLabel(font: FontObject): string {
  if (font.category === 'type3') return `${formatNumber(font.charProcs ?? 0)} glyph procedures`;
  const program = font.program;
  if (!program || program.numGlyphs === null) return '—';
  const total = `${program.numGlyphs} ${program.numGlyphs === 1 ? 'glyph' : 'glyphs'}`;
  if (program.outlinedGlyphs !== null && program.outlinedGlyphs < program.numGlyphs) {
    const empty = program.numGlyphs - program.outlinedGlyphs;
    return `${total} (${program.outlinedGlyphs} drawn, ${empty} empty ${empty === 1 ? 'slot' : 'slots'})`;
  }
  return total;
}

export function sizeLabel(program: FontProgram | null): string {
  if (!program) return '—';
  if (program.decodedSize === null) return `${formatBytes(program.storedSize)} stored (could not be decoded)`;
  if (program.decodedSize === program.storedSize) return formatBytes(program.decodedSize);
  return `${formatBytes(program.decodedSize)} (${formatBytes(program.storedSize)} compressed)`;
}

/** Short PDF type for the table: "Type 0 · TrueType", "Type 1", "Type 3". */
export function pdfTypeShort(font: Pick<FontObject, 'subtype' | 'descendantSubtype'>): string {
  if (font.subtype === 'Type0') {
    const flavor = font.descendantSubtype === 'CIDFontType2' ? 'TrueType' : font.descendantSubtype === 'CIDFontType0' ? 'CFF' : '?';
    return `Type 0 · ${flavor}`;
  }
  return font.subtype.replace(/^Type(\d)$/, 'Type $1');
}

/** One or two words for the Permissions column; the tooltip explains. */
export function permissionsShort(font: FontObject): string {
  const program = font.program;
  if (font.category === 'type3') return 'Not applicable';
  if (!program) return 'Unknown';
  const fsType = program.fsType;
  if (!fsType) return program.format === 'cff' || program.format === 'type1' ? 'Not recorded' : 'Unknown';
  const usage = { installable: 'Installable', restricted: 'Restricted', 'preview-print': 'Preview & print', editable: 'Editable', invalid: 'Invalid' }[fsType.usage];
  return fsType.noSubsetting ? `${usage} · no subsetting` : usage;
}

/** The license as declared by the embedded program, or null when the file does not state one. */
export function declaredLicense(font: FontObject): string | null {
  const names = font.program?.names;
  return names?.license ?? names?.licenseUrl ?? null;
}

/** Tooltip of the License cell when no license is stated: the clues the file does hold. */
export function licenseClues(font: FontObject): string {
  const names = font.program?.names ?? {};
  const clues: string[] = [];
  if (names.copyright) clues.push(`copyright: ${names.copyright}`);
  if (names.manufacturer) clues.push(`manufacturer: ${names.manufacturer}`);
  if (names.trademark) clues.push(`trademark: ${names.trademark}`);
  if (names.notice && names.notice !== names.copyright) clues.push(`notice: ${names.notice}`);
  const base = 'The file does not state a license: the agreement with the foundry prevails.';
  if (font.category === 'type3') return `${base} A Type 3 font holds nothing but its name.`;
  if (!font.program) return `${base} The font is not embedded: only its name is known.`;
  return clues.length ? `${base} Clues in the font: ${clues.map((c) => c.replace(/[.\s]+$/, '')).join('; ')}.` : `${base} The embedded program holds no copyright or manufacturer either.`;
}

/** An http(s) URL from the font's name table, or null (other schemes are shown as text only). */
export function safeUrl(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}
