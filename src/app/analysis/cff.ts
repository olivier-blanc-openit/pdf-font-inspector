import { ByteReader, latin1 } from './binary';
import { cleanOptional } from './text';

/**
 * Minimal Compact Font Format reader (Adobe Technical Note #5176):
 * header, Name INDEX, Top DICT, String INDEX, CharStrings count.
 * A bare CFF program has no OS/2 table, hence no fsType.
 */
export interface CffInfo {
  readonly majorVersion: number;
  /** PostScript name from the Name INDEX. */
  readonly fontName?: string;
  readonly notice?: string;
  readonly copyright?: string;
  readonly fullName?: string;
  readonly familyName?: string;
  /** True when the Top DICT has a ROS operator (CID-keyed font). */
  readonly cidKeyed: boolean;
  /** Number of glyphs in the CharStrings INDEX, or null. */
  readonly numGlyphs: number | null;
}

interface CffIndex {
  readonly items: Uint8Array[];
  /** Offset just after the INDEX. */
  readonly end: number;
}

function readIndex(reader: ByteReader, offset: number): CffIndex {
  const count = reader.u16(offset);
  if (count === 0) return { items: [], end: offset + 2 };
  const offSize = reader.u8(offset + 2);
  if (offSize < 1 || offSize > 4) throw new Error(`invalid INDEX offSize ${offSize}`);
  const offsetsAt = offset + 3;
  const dataStart = offsetsAt + (count + 1) * offSize - 1;
  const items: Uint8Array[] = [];
  let previous = reader.uint(offsetsAt, offSize);
  for (let i = 1; i <= count; i++) {
    const next = reader.uint(offsetsAt + i * offSize, offSize);
    if (next < previous) throw new Error('INDEX offsets are not increasing');
    items.push(reader.slice(dataStart + previous, next - previous));
    previous = next;
  }
  return { items, end: dataStart + previous };
}

/** Counts INDEX entries without reading them. */
function indexCount(reader: ByteReader, offset: number): number {
  return reader.u16(offset);
}

type Operands = number[];

/** Parses a DICT into operator → operands. Two-byte operators are keyed 1200 + second byte. */
export function parseDict(bytes: Uint8Array): Map<number, Operands> {
  const reader = new ByteReader(bytes);
  const result = new Map<number, Operands>();
  let operands: Operands = [];
  let i = 0;
  while (i < bytes.length) {
    const b0 = reader.u8(i);
    if (b0 <= 21) {
      let op = b0;
      i += 1;
      if (b0 === 12) {
        op = 1200 + reader.u8(i);
        i += 1;
      }
      result.set(op, operands);
      operands = [];
    } else if (b0 === 28) {
      operands.push(reader.i16(i + 1));
      i += 3;
    } else if (b0 === 29) {
      operands.push(reader.i32(i + 1));
      i += 5;
    } else if (b0 === 30) {
      // Real number: nibbles terminated by 0xf. The value itself is not needed.
      i += 1;
      for (;;) {
        const byte = reader.u8(i++);
        if ((byte & 0x0f) === 0x0f || (byte & 0xf0) === 0xf0) break;
      }
      operands.push(NaN);
    } else if (b0 >= 32 && b0 <= 246) {
      operands.push(b0 - 139);
      i += 1;
    } else if (b0 >= 247 && b0 <= 250) {
      operands.push((b0 - 247) * 256 + reader.u8(i + 1) + 108);
      i += 2;
    } else if (b0 >= 251 && b0 <= 254) {
      operands.push(-(b0 - 251) * 256 - reader.u8(i + 1) - 108);
      i += 2;
    } else {
      throw new Error(`reserved DICT byte ${b0}`);
    }
  }
  return result;
}

const STANDARD_STRING_COUNT = 391;
const OP = {
  notice: 1,
  fullName: 2,
  familyName: 3,
  charStrings: 17,
  copyright: 1200,
  ros: 1230,
} as const;

export function isCff(bytes: Uint8Array): boolean {
  // Major version 1, header size >= 4, offSize 1–4.
  return bytes.length >= 4 && bytes[0] === 1 && bytes[2] >= 4 && bytes[3] >= 1 && bytes[3] <= 4;
}

/** Parses a CFF (version 1) program. CFF2 programs only report their version. */
export function parseCff(bytes: Uint8Array): CffInfo {
  const reader = new ByteReader(bytes);
  const majorVersion = reader.u8(0);
  if (majorVersion === 2) return { majorVersion, cidKeyed: false, numGlyphs: null };
  if (majorVersion !== 1) throw new Error(`unsupported CFF major version ${majorVersion}`);
  const headerSize = reader.u8(2);
  const nameIndex = readIndex(reader, headerSize);
  const topDictIndex = readIndex(reader, nameIndex.end);
  const stringIndex = readIndex(reader, topDictIndex.end);
  if (topDictIndex.items.length === 0) throw new Error('empty Top DICT INDEX');

  const dict = parseDict(topDictIndex.items[0]);
  const sid = (op: number): string | undefined => {
    const operands = dict.get(op);
    const value = operands?.[operands.length - 1];
    if (value === undefined || !Number.isInteger(value) || value < STANDARD_STRING_COUNT) return undefined;
    const item = stringIndex.items[value - STANDARD_STRING_COUNT];
    return item ? cleanOptional(latin1(item)) : undefined;
  };

  let numGlyphs: number | null = null;
  const charStrings = dict.get(OP.charStrings)?.[0];
  if (charStrings !== undefined && Number.isInteger(charStrings) && charStrings > 0) {
    try {
      numGlyphs = indexCount(reader, charStrings);
    } catch {
      numGlyphs = null;
    }
  }

  const fontName = nameIndex.items[0];
  return {
    majorVersion,
    fontName: fontName ? cleanOptional(latin1(fontName)) : undefined,
    notice: sid(OP.notice),
    copyright: sid(OP.copyright),
    fullName: sid(OP.fullName),
    familyName: sid(OP.familyName),
    cidKeyed: dict.has(OP.ros),
    numGlyphs,
  };
}
