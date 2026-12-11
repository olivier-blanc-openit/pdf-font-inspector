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
    'Glyph slots in the embedded program. Subsets often keep every slot of the original font but empty the unused ones: only glyphs with outlines are really in the file.',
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
