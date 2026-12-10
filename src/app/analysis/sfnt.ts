import { ByteReader, errorMessage } from './binary';
import { CffInfo, parseCff } from './cff';
import { decodeFsType, FsTypeInfo } from './fstype';
import { cleanOptional, decodeMacRoman, decodeUtf16be } from './text';

/** `name` table entries the report shows, by name ID. */
export const NAME_IDS = {
  copyright: 0,
  family: 1,
  subfamily: 2,
  fullName: 4,
  postscriptName: 6,
  trademark: 7,
  manufacturer: 8,
  license: 13,
  licenseUrl: 14,
} as const;

export type NameKey = keyof typeof NAME_IDS;
export type FontNames = Partial<Record<NameKey, string>>;

/** Tables whose absence is worth mentioning (they carry licensing or text information). */
export const NOTABLE_TABLES = ['OS/2', 'name', 'cmap', 'post'] as const;

export interface SfntInfo {
  /** Outline flavor from the header: 'truetype' (glyf) or 'cff' ('OTTO'). */
  readonly flavor: 'truetype' | 'cff';
  /** True when the program is a TrueType/OpenType collection (only the first font is read). */
  readonly collection: boolean;
  readonly tables: string[];
  readonly missingTables: string[];
  /** Decoded OS/2.fsType, or null when the OS/2 table is absent or unreadable. */
  readonly fsType: FsTypeInfo | null;
  readonly names: FontNames;
  /** maxp.numGlyphs, or null. Subsets often keep every glyph slot and empty the unused ones. */
  readonly numGlyphs: number | null;
  /** TrueType glyphs that have outline data (from `loca`), or null. */
  readonly outlinedGlyphs: number | null;
  /** Parsed `CFF ` table for CFF-flavored OpenType. */
  readonly cff: CffInfo | null;
  readonly warnings: string[];
}

interface TableRecord {
  readonly offset: number;
  readonly length: number;
}

const TRUETYPE_VERSIONS = new Set([0x00010000, 0x74727565 /* 'true' */]);
const OTTO = 0x4f54544f;
const TTCF = 0x74746366;

/** True when the bytes start with an sfnt or collection signature. */
export function isSfnt(bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  const tag = new ByteReader(bytes).u32(0);
  return TRUETYPE_VERSIONS.has(tag) || tag === OTTO || tag === TTCF;
}

/**
 * Reads the table directory and the OS/2, name and maxp tables of a TrueType
 * or OpenType program. Throws only if the table directory itself is unreadable;
 * problems in individual tables become warnings.
 */
export function parseSfnt(bytes: Uint8Array): SfntInfo {
  const reader = new ByteReader(bytes);
  const warnings: string[] = [];
  let dirOffset = 0;
  let collection = false;
  if (reader.u32(0) === TTCF) {
    collection = true;
    const numFonts = reader.u32(8);
    if (numFonts < 1) throw new Error('font collection contains no fonts');
    dirOffset = reader.u32(12);
    if (numFonts > 1) warnings.push(`Font collection with ${numFonts} fonts: only the first one is described.`);
  }
  const version = reader.u32(dirOffset);
  if (!TRUETYPE_VERSIONS.has(version) && version !== OTTO) {
    throw new Error(`unknown sfnt version 0x${version.toString(16).padStart(8, '0')}`);
  }
  const numTables = reader.u16(dirOffset + 4);
  const records = new Map<string, TableRecord>();
  for (let i = 0; i < numTables; i++) {
    const at = dirOffset + 12 + i * 16;
    const tag = reader.tag(at);
    const offset = reader.u32(at + 8);
    const length = reader.u32(at + 12);
    if (offset + length > bytes.length) {
      warnings.push(`Table '${tag.trim()}' points outside the font program.`);
      continue;
    }
    records.set(tag, { offset, length });
  }
  const tables = [...records.keys()].sort();
  const missingTables = NOTABLE_TABLES.filter((t) => !records.has(t));

  const read = <T>(tag: string, parse: (r: ByteReader) => T): T | null => {
    const record = records.get(tag);
    if (!record) return null;
    try {
      return parse(new ByteReader(reader.slice(record.offset, record.length)));
    } catch (error) {
      warnings.push(`Table '${tag.trim()}' is unreadable: ${errorMessage(error)}.`);
      return null;
    }
  };

  const fsType = read('OS/2', (t) => decodeFsType(t.u16(8)));
  const names = read('name', parseNameTable) ?? {};
  const numGlyphs = read('maxp', (t) => t.u16(4));
  let outlinedGlyphs: number | null = null;
  if (numGlyphs !== null && records.has('glyf')) {
    const locaFormat = read('head', (t) => t.i16(50));
    if (locaFormat !== null) outlinedGlyphs = read('loca', (t) => countOutlinedGlyphs(t, numGlyphs, locaFormat));
  }
  let cff: CffInfo | null = null;
  if (version === OTTO) {
    cff = read('CFF ', (t) => parseCff(t.bytes));
    if (!cff && !records.has('CFF ') && records.has('CFF2')) {
      warnings.push("CFF2 outlines: the 'CFF2' table has no copyright notice to read.");
    }
  }
  return {
    flavor: version === OTTO ? 'cff' : 'truetype',
    collection,
    tables,
    missingTables,
    fsType,
    names,
    numGlyphs,
    outlinedGlyphs,
    cff,
    warnings,
  };
}

/** Counts glyphs whose `loca` entry has a non-zero length. */
export function countOutlinedGlyphs(loca: ByteReader, numGlyphs: number, indexToLocFormat: number): number {
  const entry = (i: number): number => (indexToLocFormat === 0 ? loca.u16(i * 2) * 2 : loca.u32(i * 4));
  let count = 0;
  let previous = entry(0);
  for (let i = 1; i <= numGlyphs; i++) {
    const next = entry(i);
    if (next > previous) count += 1;
    previous = next;
  }
  return count;
}

/** Lower is better. Windows English first, then any Windows, then Mac Roman English, then Unicode. */
function recordRank(platform: number, encoding: number, language: number): number {
  if (platform === 3 && (encoding === 1 || encoding === 10) && language === 0x409) return 0;
  if (platform === 3 && language === 0x409) return 1;
  if (platform === 3 && (encoding === 1 || encoding === 10)) return 2;
  if (platform === 1 && encoding === 0 && language === 0) return 3;
  if (platform === 0) return 4;
  if (platform === 3) return 5;
  if (platform === 1 && encoding === 0) return 6;
  return Infinity;
}

function decodeNameRecord(platform: number, encoding: number, bytes: Uint8Array): string | undefined {
  if (platform === 0 || platform === 3) return decodeUtf16be(bytes);
  if (platform === 1 && encoding === 0) return decodeMacRoman(bytes);
  return undefined;
}

/** Reads the `name` table records listed in {@link NAME_IDS}, picking the best record per ID. */
export function parseNameTable(table: ByteReader): FontNames {
  const count = table.u16(2);
  const stringOffset = table.u16(4);
  const wanted = new Map<number, NameKey>(Object.entries(NAME_IDS).map(([key, id]) => [id, key as NameKey]));
  const best = new Map<NameKey, { rank: number; value: string }>();
  for (let i = 0; i < count; i++) {
    const at = 6 + i * 12;
    if (at + 12 > table.length) break;
    const platform = table.u16(at);
    const encoding = table.u16(at + 2);
    const language = table.u16(at + 4);
    const key = wanted.get(table.u16(at + 6));
    if (!key) continue;
    const rank = recordRank(platform, encoding, language);
    const current = best.get(key);
    if (rank === Infinity || (current && current.rank <= rank)) continue;
    const length = table.u16(at + 8);
    const offset = stringOffset + table.u16(at + 10);
    if (offset + length > table.length) continue;
    const value = cleanOptional(decodeNameRecord(platform, encoding, table.slice(offset, length)));
    if (value !== undefined) best.set(key, { rank, value });
  }
  const names: FontNames = {};
  for (const [key, { value }] of best) names[key] = value;
  return names;
}
