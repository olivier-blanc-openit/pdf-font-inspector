import { latin1 } from './binary';
import { decodeFsType, FsTypeInfo } from './fstype';
import { cleanOptional } from './text';

/** Information read from the cleartext part of a Type 1 font program (FontFile). */
export interface Type1Info {
  readonly fontName?: string;
  readonly notice?: string;
  readonly copyright?: string;
  readonly fullName?: string;
  readonly familyName?: string;
  /** Adobe's optional `/FSType` key in the FontInfo dictionary, same bits as OS/2.fsType. */
  readonly fsType: FsTypeInfo | null;
}

export function isType1(bytes: Uint8Array): boolean {
  return (bytes[0] === 0x80 && bytes[1] === 0x01) || (bytes[0] === 0x25 && bytes[1] === 0x21); // PFB or "%!"
}

/**
 * Returns the cleartext part: the first PFB segment, or the first `length1`
 * bytes, or everything up to `eexec`.
 */
export function cleartextPart(bytes: Uint8Array, length1?: number): Uint8Array {
  if (bytes[0] === 0x80 && bytes[1] === 0x01 && bytes.length >= 6) {
    const size = bytes[2] | (bytes[3] << 8) | (bytes[4] << 16) | (bytes[5] << 24);
    return bytes.subarray(6, Math.min(bytes.length, 6 + size));
  }
  if (length1 && length1 > 0 && length1 <= bytes.length) return bytes.subarray(0, length1);
  const text = latin1(bytes.subarray(0, Math.min(bytes.length, 65536)));
  const eexec = text.indexOf('eexec');
  return eexec >= 0 ? bytes.subarray(0, eexec + 5) : bytes.subarray(0, Math.min(bytes.length, 65536));
}

/** Reads a PostScript string literal "( … )" starting at `start` (the opening parenthesis). */
function readPsString(text: string, start: number): string | undefined {
  if (text[start] !== '(') return undefined;
  let depth = 0;
  let out = '';
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') {
      const next = text[i + 1] ?? '';
      const escapes: Record<string, string> = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\' };
      if (/[0-7]/.test(next)) {
        const octal = /^[0-7]{1,3}/.exec(text.slice(i + 1))![0];
        out += String.fromCharCode(parseInt(octal, 8));
        i += octal.length;
      } else {
        out += escapes[next] ?? next;
        i += 1;
      }
      continue;
    }
    if (c === '(') {
      depth += 1;
      if (depth === 1) continue;
    } else if (c === ')') {
      depth -= 1;
      if (depth === 0) return out;
    }
    out += c;
  }
  return undefined;
}

function stringValue(text: string, key: string): string | undefined {
  const match = new RegExp(`/${key}\\s*\\(`).exec(text);
  if (!match) return undefined;
  return cleanOptional(readPsString(text, match.index + match[0].length - 1));
}

export function parseType1(bytes: Uint8Array, length1?: number): Type1Info {
  const text = latin1(cleartextPart(bytes, length1));
  const fontName = /\/FontName\s*\/([^\s/[\]{}()<>%]+)/.exec(text)?.[1];
  const fsType = /\/FSType\s+(\d+)/.exec(text)?.[1];
  return {
    fontName: cleanOptional(fontName),
    notice: stringValue(text, 'Notice'),
    copyright: stringValue(text, 'Copyright'),
    fullName: stringValue(text, 'FullName'),
    familyName: stringValue(text, 'FamilyName'),
    fsType: fsType === undefined ? null : decodeFsType(Number(fsType)),
  };
}
