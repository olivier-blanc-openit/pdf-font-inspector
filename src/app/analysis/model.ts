import type { FsTypeInfo } from './fstype';
import type { FontNames } from './sfnt';

/** How a font is stored in the PDF. */
export type EmbeddingCategory = 'subset' | 'full' | 'type3' | 'not-embedded';

export const CATEGORY_ORDER: readonly EmbeddingCategory[] = ['subset', 'full', 'type3', 'not-embedded'];

/** Stream of the FontDescriptor that holds the font program. */
export type FontFileKey = 'FontFile' | 'FontFile2' | 'FontFile3';

export type ProgramFormat = 'truetype' | 'opentype-cff' | 'cff' | 'type1' | 'unknown';

export interface ProgramNames extends FontNames {
  /** CFF Top DICT or Type 1 `Notice`. */
  notice?: string;
}

export interface FontProgram {
  readonly stream: FontFileKey;
  /** `/Subtype` of a FontFile3 stream (Type1C, CIDFontType0C, OpenType). */
  readonly streamSubtype: string | null;
  readonly format: ProgramFormat;
  /** Size of the decoded program, in bytes (null when decoding failed). */
  readonly decodedSize: number | null;
  /** Size as stored in the file (compressed), in bytes. */
  readonly storedSize: number;
  readonly fsType: FsTypeInfo | null;
  /** Where fsType was read: the OS/2 table, or the optional Type 1 /FSType key. */
  readonly fsTypeSource: 'OS/2' | 'Type 1 FontInfo' | null;
  readonly names: ProgramNames;
  readonly numGlyphs: number | null;
  /** TrueType glyphs with outline data; subsets keep glyph slots but empty the unused ones. */
  readonly outlinedGlyphs: number | null;
  /** sfnt table tags, or null for non-sfnt programs. */
  readonly tables: string[] | null;
  readonly missingTables: string[];
  /** True for CID-keyed CFF programs. */
  readonly cidKeyed: boolean;
}

export type AlertCode = 'restricted-embedded' | 'not-embedded' | 'subset-forbidden' | 'no-tounicode';
export type AlertSeverity = 'danger' | 'warning';

export interface Alert {
  readonly code: AlertCode;
  readonly severity: AlertSeverity;
  readonly message: string;
}

/** One font object of the PDF (Type 0 fonts include their descendant CIDFont). */
export interface FontObject {
  /** Stable identifier: "12 0 R" for indirect objects, "inline-N" for direct dictionaries. */
  readonly id: string;
  readonly objectNumber: number | null;
  /** Full name, subset prefix included, e.g. "EAAAAA+IconsRegular". */
  readonly name: string;
  /** Name without the subset prefix. */
  readonly baseName: string;
  /** Six-letter subset tag (without "+"), or null. */
  readonly subsetPrefix: string | null;
  readonly nameSource: 'BaseFont' | 'FontName' | 'none';
  /** PDF font subtype: Type0, Type1, MMType1, TrueType, Type3… */
  readonly subtype: string;
  /** CIDFontType0 or CIDFontType2 for Type 0 fonts. */
  readonly descendantSubtype: string | null;
  readonly category: EmbeddingCategory;
  readonly program: FontProgram | null;
  /** Number of glyph procedures of a Type 3 font. */
  readonly charProcs: number | null;
  /** Glyph count: from the program, or the Type 3 CharProcs. */
  readonly glyphCount: number | null;
  readonly encoding: string;
  readonly toUnicode: boolean;
  /**
   * Characters the ToUnicode map gives for this font's glyphs (sorted code
   * points). For a subset or a Type 3 font, the characters actually in the file.
   * Null without a readable ToUnicode map.
   */
  readonly characters: { readonly codePoints: number[]; readonly truncated: boolean } | null;
  /** True for one of the 14 standard PDF fonts. */
  readonly standard14: boolean;
  /** 1-based page numbers where the font is declared (directly or indirectly). */
  readonly pages: number[];
  readonly alerts: Alert[];
  /** Informational notes. */
  readonly notes: string[];
  /** Problems met while reading this font (it was still reported). */
  readonly warnings: string[];
}

/** Font objects sharing a name, PDF type and embedding category. */
export interface FontGroup {
  readonly key: string;
  readonly name: string;
  readonly baseName: string;
  readonly subsetPrefix: string | null;
  readonly subtype: string;
  readonly descendantSubtype: string | null;
  readonly category: EmbeddingCategory;
  readonly objects: FontObject[];
  readonly pages: number[];
  /** Alerts of all objects, one per code. */
  readonly alerts: Alert[];
}

export interface DocumentInfo {
  readonly fileName: string | null;
  readonly fileSize: number;
  readonly pdfVersion: string | null;
  readonly pageCount: number;
  readonly title?: string;
  readonly author?: string;
  readonly subject?: string;
  readonly keywords?: string;
  readonly creator?: string;
  readonly producer?: string;
  /** ISO 8601, with the offset of the original date when present. */
  readonly creationDate?: string;
  readonly modDate?: string;
}

export type VerdictTone = 'ok' | 'warning' | 'danger' | 'neutral';

export interface Verdict {
  readonly tone: VerdictTone;
  readonly headline: string;
  readonly detail: string;
}

export interface ReportSummary {
  /** Distinct fonts (groups) per category. */
  readonly counts: Record<EmbeddingCategory, number>;
  readonly fontCount: number;
  readonly objectCount: number;
  readonly alertCounts: Record<AlertSeverity, number>;
  readonly verdict: Verdict;
  /** What a reader could extract from the file (font programs), in one or two sentences. */
  readonly extraction: string;
}

export interface FontReport {
  readonly schemaVersion: 1;
  readonly document: DocumentInfo;
  readonly fonts: FontObject[];
  readonly groups: FontGroup[];
  readonly summary: ReportSummary;
  /** Document-level problems that did not stop the analysis. */
  readonly warnings: string[];
}

export type AnalysisErrorCode = 'not-pdf' | 'encrypted' | 'corrupted';

export class AnalysisError extends Error {
  constructor(
    readonly code: AnalysisErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'AnalysisError';
  }
}
