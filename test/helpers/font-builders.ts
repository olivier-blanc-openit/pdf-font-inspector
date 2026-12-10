/**
 * Builders for minimal, synthetic font programs used by the unit tests.
 * They produce just enough structure for the parsers; they are not valid fonts.
 */

export function u16(value: number): number[] {
  return [(value >> 8) & 0xff, value & 0xff];
}

export function u32(value: number): number[] {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

export function ascii(text: string): number[] {
  return [...text].map((c) => c.charCodeAt(0) & 0xff);
}

export function utf16be(text: string): number[] {
  return [...text].flatMap((c) => u16(c.charCodeAt(0)));
}

/** Assembles an sfnt from tables (tag → bytes). Checksums are left at zero. */
export function buildSfnt(tables: Record<string, number[] | Uint8Array>, version = 0x00010000): Uint8Array {
  const tags = Object.keys(tables).sort();
  const headerSize = 12 + tags.length * 16;
  const out: number[] = [...u32(version), ...u16(tags.length), 0, 0, 0, 0, 0, 0];
  let offset = headerSize;
  const bodies: number[] = [];
  for (const tag of tags) {
    const body = [...tables[tag]];
    out.push(...ascii(tag.padEnd(4, ' ')), ...u32(0), ...u32(offset), ...u32(body.length));
    while (body.length % 4) body.push(0);
    bodies.push(...body);
    offset += body.length;
  }
  return Uint8Array.from([...out, ...bodies]);
}

/** OS/2 table with only the fields up to fsType filled in (version, xAvgCharWidth, usWeightClass, usWidthClass, fsType). */
export function os2Table(fsType: number): number[] {
  return [...u16(4), ...u16(500), ...u16(400), ...u16(5), ...u16(fsType), ...new Array(86).fill(0)];
}

export function maxpTable(numGlyphs: number): number[] {
  return [...u32(0x00005000), ...u16(numGlyphs)];
}

export interface NameRecordSpec {
  platform: number;
  encoding: number;
  language: number;
  nameId: number;
  value: string;
}

/** `name` table, format 0. Strings are UTF-16BE for platforms 0 and 3, ASCII/Mac Roman bytes otherwise. */
export function nameTable(records: NameRecordSpec[]): number[] {
  const strings: number[] = [];
  const entries: number[] = [];
  for (const r of records) {
    const bytes = r.platform === 1 ? ascii(r.value) : utf16be(r.value);
    entries.push(...u16(r.platform), ...u16(r.encoding), ...u16(r.language), ...u16(r.nameId));
    entries.push(...u16(bytes.length), ...u16(strings.length));
    strings.push(...bytes);
  }
  const stringOffset = 6 + records.length * 12;
  return [...u16(0), ...u16(records.length), ...u16(stringOffset), ...entries, ...strings];
}

export function windowsName(nameId: number, value: string): NameRecordSpec {
  return { platform: 3, encoding: 1, language: 0x409, nameId, value };
}

/** CFF INDEX with offSize 2. */
export function cffIndex(items: number[][]): number[] {
  if (items.length === 0) return u16(0);
  const out = [...u16(items.length), 2];
  let offset = 1;
  out.push(...u16(offset));
  for (const item of items) {
    offset += item.length;
    out.push(...u16(offset));
  }
  return [...out, ...items.flat()];
}

/** DICT integer operand, always 3 bytes (operator 28) so sizes stay predictable. */
export function dictInt(value: number): number[] {
  return [28, ...u16(value & 0xffff)];
}

export interface CffSpec {
  fontName?: string;
  notice?: string;
  copyright?: string;
  fullName?: string;
  cidKeyed?: boolean;
  glyphs?: number;
}

/** Builds a CFF v1 program with a Top DICT referencing custom strings (SIDs 391+). */
export function buildCff(spec: CffSpec): Uint8Array {
  const strings: string[] = [];
  const sid = (text: string): number => {
    strings.push(text);
    return 390 + strings.length;
  };
  const dictWithoutCharStrings: number[] = [];
  if (spec.cidKeyed) {
    const registry = sid('Adobe');
    const ordering = sid('Identity');
    dictWithoutCharStrings.push(...dictInt(registry), ...dictInt(ordering), ...dictInt(0), 12, 30);
  }
  if (spec.notice) dictWithoutCharStrings.push(...dictInt(sid(spec.notice)), 1);
  if (spec.fullName) dictWithoutCharStrings.push(...dictInt(sid(spec.fullName)), 2);
  if (spec.copyright) dictWithoutCharStrings.push(...dictInt(sid(spec.copyright)), 12, 0);

  const header = [1, 0, 4, 2];
  const nameIndex = cffIndex([ascii(spec.fontName ?? 'Test-Font')]);
  const stringIndex = cffIndex(strings.map(ascii));
  const charStringsSize = 4; // dictInt (3 bytes) + operator 17
  const topDictSize = dictWithoutCharStrings.length + (spec.glyphs ? charStringsSize : 0);
  const topDictIndexSize = cffIndex([new Array(topDictSize).fill(0)]).length;
  const charStringsOffset = header.length + nameIndex.length + topDictIndexSize + stringIndex.length;
  const topDict = [...dictWithoutCharStrings];
  if (spec.glyphs) topDict.push(...dictInt(charStringsOffset), 17);
  const charStrings = spec.glyphs ? cffIndex(Array.from({ length: spec.glyphs }, () => [14])) : [];
  return Uint8Array.from([...header, ...nameIndex, ...cffIndex([topDict]), ...stringIndex, ...charStrings]);
}
