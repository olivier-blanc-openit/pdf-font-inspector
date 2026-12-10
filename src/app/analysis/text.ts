/** Maximum length kept for any string read from the PDF. */
export const MAX_TEXT_LENGTH = 2000;

// C0 and C1 control characters except tab and line feed, plus DEL, and
// bidirectional overrides/isolates that could visually reorder the report.
// eslint-disable-next-line no-control-regex
const UNSAFE_CHARS = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069\uFEFF]/g;

/**
 * Normalizes an untrusted string read from the PDF for display as plain text:
 * removes control characters, normalizes line breaks, trims, caps the length.
 * The UI must still render it as text (never as HTML).
 */
export function cleanText(value: string, max = MAX_TEXT_LENGTH): string {
  let text = value.replace(/\r\n?/g, '\n').replace(UNSAFE_CHARS, '').replace(/[ \t]+\n/g, '\n').trim();
  if (text.length > max) text = `${text.slice(0, max)}…`;
  return text;
}

/** Same as {@link cleanText}, returning undefined for an empty result. */
export function cleanOptional(value: string | undefined | null, max = MAX_TEXT_LENGTH): string | undefined {
  if (value == null) return undefined;
  const text = cleanText(value, max);
  return text === '' ? undefined : text;
}

const MAC_ROMAN_HIGH =
  'ÄÅÇÉÑÖÜáàâäãåçéèêëíìîïñóòôöõúùûü†°¢£§•¶ß®©™´¨≠ÆØ∞±≤≥¥µ∂∑∏π∫ªºΩæø' +
  '¿¡¬√ƒ≈∆«»…\u00A0ÀÃÕŒœ–—“”‘’÷◊ÿŸ⁄€‹›ﬁﬂ‡·‚„‰ÂÊÁËÈÍÎÏÌÓÔ\uF8FFÒÚÛÙıˆ˜¯˘˙˚¸˝˛ˇ';

/** Decodes Mac OS Roman bytes (used by Macintosh `name` records and some Type 1 strings). */
export function decodeMacRoman(bytes: Uint8Array): string {
  let out = '';
  for (const byte of bytes) out += byte < 0x80 ? String.fromCharCode(byte) : MAC_ROMAN_HIGH[byte - 0x80];
  return out;
}

/** Decodes UTF-16BE bytes, ignoring a trailing odd byte. */
export function decodeUtf16be(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i + 1 < bytes.length; i += 2) out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
  return out;
}

/**
 * Parses a PDF date string ("D:YYYYMMDDHHmmSSOHH'mm'", ISO 32000-1 §7.9.4).
 * Returns an ISO 8601 string keeping the original offset, or undefined.
 */
export function parsePdfDate(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const match = /^(?:D:)?(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?\s*(?:([Zz+-])(?:(\d{2})'?(\d{2})?'?)?)?/.exec(
    value.trim(),
  );
  if (!match) return undefined;
  const [, y, mo = '01', d = '01', h = '00', mi = '00', s = '00', sign, oh = '00', om = '00'] = match;
  const ranges: [string, number, number][] = [
    [mo, 1, 12],
    [d, 1, 31],
    [h, 0, 23],
    [mi, 0, 59],
    [s, 0, 59],
  ];
  if (ranges.some(([v, min, max]) => Number(v) < min || Number(v) > max)) return undefined;
  const base = `${y}-${mo}-${d}T${h}:${mi}:${s}`;
  if (!sign) return base;
  if (sign === 'Z' || sign === 'z') return `${base}Z`;
  return `${base}${sign}${oh}:${om}`;
}
