/**
 * Reads the characters a ToUnicode CMap maps glyphs to (ISO 32000-1 §9.10.3):
 * `beginbfchar` pairs and `beginbfrange` ranges, in both forms
 * (`<lo> <hi> <dst>` and `<lo> <hi> [<dst1> <dst2> …]`).
 * Destinations are UTF-16BE; a ligature maps to several characters.
 */

/** Upper bound on the number of mappings read, against malformed or hostile CMaps. */
export const MAX_MAPPINGS = 70_000;

function hexToUnits(hex: string): number[] {
  const clean = hex.replace(/[^0-9A-Fa-f]/g, '');
  const padded = clean.length % 4 === 0 ? clean : clean.padEnd(clean.length + (4 - (clean.length % 4)), '0');
  const units: number[] = [];
  for (let i = 0; i < padded.length; i += 4) units.push(parseInt(padded.slice(i, i + 4), 16));
  return units;
}

function addUnits(units: number[], into: Set<number>): void {
  const text = String.fromCharCode(...units);
  for (const char of text) {
    const codePoint = char.codePointAt(0)!;
    if (codePoint !== 0xfffd && !(codePoint >= 0xd800 && codePoint <= 0xdfff)) into.add(codePoint);
  }
}

export interface ToUnicodeResult {
  /** Unique code points, sorted. */
  readonly codePoints: number[];
  /** True when the CMap was cut at {@link MAX_MAPPINGS}. */
  readonly truncated: boolean;
}

export function parseToUnicode(cmap: string): ToUnicodeResult {
  const found = new Set<number>();
  let mappings = 0;
  let truncated = false;
  const take = (): boolean => {
    if (mappings >= MAX_MAPPINGS) {
      truncated = true;
      return false;
    }
    mappings += 1;
    return true;
  };

  for (const section of cmap.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    const strings = [...section[1].matchAll(/<([^>]*)>/g)].map((m) => m[1]);
    for (let i = 0; i + 1 < strings.length; i += 2) {
      if (!take()) break;
      addUnits(hexToUnits(strings[i + 1]), found);
    }
  }

  for (const section of cmap.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const range of section[1].matchAll(/<([^>]*)>\s*<([^>]*)>\s*(?:<([^>]*)>|\[([^\]]*)\])/g)) {
      const low = parseInt(range[1].replace(/\s/g, '') || '0', 16);
      const high = parseInt(range[2].replace(/\s/g, '') || '0', 16);
      if (!Number.isFinite(low) || !Number.isFinite(high) || high < low) continue;
      if (range[3] !== undefined) {
        // Consecutive codes map to consecutive values: the last unit increments.
        const base = hexToUnits(range[3]);
        if (base.length === 0) continue;
        for (let offset = 0; offset <= high - low; offset++) {
          if (!take()) break;
          const units = [...base];
          units[units.length - 1] = (units[units.length - 1] + offset) & 0xffff;
          addUnits(units, found);
        }
      } else {
        for (const destination of range[4].matchAll(/<([^>]*)>/g)) {
          if (!take()) break;
          addUnits(hexToUnits(destination[1]), found);
        }
      }
    }
  }

  return { codePoints: [...found].sort((a, b) => a - b), truncated };
}
