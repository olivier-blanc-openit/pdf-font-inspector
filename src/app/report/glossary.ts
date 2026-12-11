import type { FsTypeUsage } from '../analysis/fstype';
import type { AlertCode, EmbeddingCategory } from '../analysis/model';

/**
 * Every explanation shown in a tooltip. Kept in one place so that the wording
 * stays consistent, and so that the help replaces a long "how to read" page.
 */
export const GLOSSARY = {
  font: 'One font as the PDF names it. The same font can be stored several times in a file (one PDF object each); the details list them.',
  storage: 'How the font is stored in the file: as a subset, in full, as Type 3 drawings, or not at all.',
  pdfType: 'How the PDF refers to the font: Type 1, TrueType, Type 3, or Type 0 (composite fonts, used for large character sets and by most modern software).',
  permissions:
    'Embedding permissions the font declares in its OS/2 table (fsType). A technical flag set by the foundry, not the license itself.',
  license:
    'License text or URL found in the embedded font (name table, IDs 13 and 14). The PDF itself never states a license: the agreement with the foundry prevails.',
  pages: 'Pages that use the font, directly or through a reused element, an annotation or a form field.',
  alerts: 'Points worth checking: licensing, fonts missing from the file, or text that cannot be copied.',
  prefix:
    'Six capital letters and "+" before a name mark a subset (ISO 32000-1, §9.6.4). They only tell subsets apart; they are not part of the font name.',
  glyphs:
    'Glyph slots in the embedded program. To keep the original glyph numbers, a subset often keeps every slot up to the last glyph it needs and leaves the unused ones empty: only the drawn glyphs are really in the file (glyph 0, .notdef, is always drawn).',
  program: 'The embedded font file: FontFile (Type 1), FontFile2 (TrueType) or FontFile3 (CFF or OpenType), with its size.',
  encoding: 'How the codes in the PDF map to glyphs. Identity-H uses glyph numbers directly.',
  toUnicode: 'A map from glyphs to characters. Without it, text may not be copied, searched or read aloud correctly.',
  copyright: 'Copyright notice found in the embedded font program.',
  creator: 'The application that created the original document.',
  producer: 'The software that wrote the PDF file.',
  objects: 'The PDF objects that hold this font. Producers sometimes store the same font several times.',
  tables: 'Tables of the embedded TrueType or OpenType program. Subsets often drop OS/2, name, cmap or post.',
} as const;

export const CATEGORY_HELP: Record<EmbeddingCategory, string> = {
  subset:
    'Only the glyphs used in the document are embedded. The file looks right everywhere, and the font program can be extracted, but only with those glyphs.',
  full: 'The complete font program is embedded. The file looks right everywhere, and the whole font could be extracted from it.',
  type3:
    'Each glyph is drawn as vector paths. The file looks right everywhere; there is no font program, so no permissions or copyright to read, and nothing to extract as a font.',
  'not-embedded':
    'Only the name is in the file. Readers see the text in their own copy of the font, or in a substitute, so the file may look different elsewhere.',
};

export const USAGE_HELP: Record<FsTypeUsage, string> = {
  installable: 'fsType 0: the font may be embedded, and even installed by the reader.',
  restricted: 'fsType 2: the font must not be embedded without the owner’s permission.',
  'preview-print': 'fsType 4: the font may be embedded to view and print the document, which is then read-only.',
  editable: 'fsType 8: the font may be embedded, and the document may be edited.',
  invalid: 'The usage bits of fsType are not valid (reserved bit set).',
};

export const ALERT_LABELS: Record<AlertCode, string> = {
  'restricted-embedded': 'Restricted',
  'not-embedded': 'Not embedded',
  'subset-forbidden': 'Subset forbidden',
  'no-tounicode': 'No ToUnicode',
};

/** What each TrueType / OpenType table holds (OpenType specification). */
export const SFNT_TABLES: Record<string, string> = {
  'OS/2': 'OS/2 and Windows metrics: weight, width, vertical metrics, Unicode ranges, and the embedding permissions (fsType).',
  cmap: 'Character-to-glyph map: which glyph draws each character.',
  'cvt ': 'Control values used by the TrueType hinting instructions.',
  fpgm: 'Font program: functions used by the TrueType hinting instructions.',
  prep: 'Control value program: hinting setup run at each size.',
  gasp: 'Grid-fitting and anti-aliasing preferences per size.',
  glyf: 'Glyph outlines (TrueType quadratic curves).',
  loca: 'Index of where each glyph outline starts in the glyf table.',
  head: 'Font header: version, bounding box, units per em, creation date.',
  hhea: 'Horizontal header: ascender, descender, line gap.',
  hmtx: 'Horizontal metrics: the advance width of each glyph.',
  hdmx: 'Precomputed glyph widths for given pixel sizes.',
  maxp: 'Maximum profile: number of glyphs and memory needs.',
  name: 'Names and notices: family, style, copyright, trademark, manufacturer, license.',
  post: 'PostScript data: glyph names and data used for printing.',
  kern: 'Kerning: spacing adjustments between pairs of glyphs.',
  GPOS: 'Glyph positioning (OpenType layout): kerning, mark placement.',
  GSUB: 'Glyph substitution (OpenType layout): ligatures, alternates, small capitals.',
  GDEF: 'Glyph definitions used by OpenType layout.',
  BASE: 'Baselines for mixing scripts.',
  JSTF: 'Justification data.',
  MATH: 'Layout data for mathematical formulas.',
  'CFF ': 'PostScript outlines in Compact Font Format.',
  CFF2: 'PostScript outlines, version 2 (variable fonts).',
  VORG: 'Vertical origins of CFF glyphs.',
  vhea: 'Vertical header, for vertical text.',
  vmtx: 'Vertical metrics, for vertical text.',
  fvar: 'Variable font: design axes (weight, width…) and named instances.',
  gvar: 'Variable font: outline variations.',
  avar: 'Variable font: axis value mapping.',
  cvar: 'Variable font: hinting value variations.',
  HVAR: 'Variable font: horizontal metrics variations.',
  MVAR: 'Variable font: global metrics variations.',
  STAT: 'Style attributes: how styles of the family relate.',
  COLR: 'Color glyphs: layers.',
  CPAL: 'Color palettes.',
  'SVG ': 'Color glyphs drawn in SVG.',
  sbix: 'Color bitmap glyphs (Apple).',
  CBDT: 'Color bitmap glyph data.',
  CBLC: 'Color bitmap glyph locations.',
  EBDT: 'Embedded bitmap glyph data.',
  EBLC: 'Embedded bitmap glyph locations.',
  EBSC: 'Embedded bitmap scaling.',
  DSIG: 'Digital signature of the font file.',
  LTSH: 'Linear threshold: sizes from which glyphs scale linearly.',
  VDMX: 'Vertical device metrics for given pixel sizes.',
  PCLT: 'Data for PCL 5 printers.',
  meta: 'Metadata, such as the languages the font supports.',
};

export function sfntTableHelp(tag: string): string {
  return SFNT_TABLES[tag] ?? SFNT_TABLES[tag.padEnd(4, ' ')] ?? 'A table this tool does not describe.';
}

export const CHARACTERS_HELP =
  'Characters the glyphs stand for, read from the ToUnicode map, grouped by Unicode block. For a subset or a Type 3 font, these are the characters actually in the file; for a complete font, often only the characters used in the document.';
