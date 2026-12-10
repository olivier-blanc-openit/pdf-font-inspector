/**
 * Decoding of the OpenType `OS/2.fsType` field (font embedding licensing rights).
 * https://learn.microsoft.com/typography/opentype/spec/os2#fstype
 */

export type FsTypeUsage = 'installable' | 'restricted' | 'preview-print' | 'editable' | 'invalid';

export interface FsTypeInfo {
  /** Raw 16-bit value. */
  readonly raw: number;
  /** Usage permission (bits 0–3). */
  readonly usage: FsTypeUsage;
  /** Bit 0x0100: the font must not be subset before embedding. */
  readonly noSubsetting: boolean;
  /** Bit 0x0200: only bitmaps contained in the font may be embedded. */
  readonly bitmapOnly: boolean;
  /** Bits set outside the documented ones, or 0. */
  readonly unknownBits: number;
}

const KNOWN_BITS = 0x0002 | 0x0004 | 0x0008 | 0x0100 | 0x0200;

/**
 * The usage permissions are meant to be exclusive. When several are set, the
 * least restrictive one applies (editable > preview & print > restricted).
 * Bit 0x0001 is reserved: a value whose only usage bit is 0x0001 is "invalid".
 */
export function decodeFsType(raw: number): FsTypeInfo {
  const value = raw & 0xffff;
  let usage: FsTypeUsage;
  if ((value & 0x000f) === 0) usage = 'installable';
  else if (value & 0x0008) usage = 'editable';
  else if (value & 0x0004) usage = 'preview-print';
  else if (value & 0x0002) usage = 'restricted';
  else usage = 'invalid';
  return {
    raw: value,
    usage,
    noSubsetting: (value & 0x0100) !== 0,
    bitmapOnly: (value & 0x0200) !== 0,
    unknownBits: value & ~KNOWN_BITS & 0xffff,
  };
}

const USAGE_LABELS: Record<FsTypeUsage, string> = {
  installable: 'Installable',
  restricted: 'Restricted license (embedding forbidden)',
  'preview-print': 'Preview & print',
  editable: 'Editable',
  invalid: 'Invalid usage bits',
};

/** One-line English label, e.g. "2 — Restricted license (embedding forbidden), no subsetting". */
export function describeFsType(info: FsTypeInfo): string {
  const parts = [USAGE_LABELS[info.usage]];
  if (info.noSubsetting) parts.push('no subsetting');
  if (info.bitmapOnly) parts.push('bitmap embedding only');
  if (info.unknownBits) parts.push(`unknown bits 0x${info.unknownBits.toString(16).padStart(4, '0')}`);
  return `${info.raw} — ${parts.join(', ')}`;
}
