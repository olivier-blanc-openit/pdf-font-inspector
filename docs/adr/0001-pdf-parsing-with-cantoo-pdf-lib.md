# 0001 — Parse PDFs with @cantoo/pdf-lib, read font programs with our own code

Status: **Adopted** (2026-12-10).

## Context

The tool inventories the fonts of a PDF entirely in the browser and must also run in Node for tests.
It needs low-level access to PDF objects, not rendering:

- every indirect `/Type /Font` object, including objects stored in object streams and files with cross-reference streams;
- FontDescriptors and their `FontFile`, `FontFile2` and `FontFile3` streams, decoded (mostly Flate);
- the page tree, resources, form XObjects and annotations;
- the trailer, to detect `/Encrypt`.

Inside the embedded font programs it needs only a few values:

- `OS/2.fsType`;
- some `name` records;
- `maxp.numGlyphs` and `loca`;
- the CFF Top DICT strings;
- the Type 1 cleartext keys.

pdf.js renders very well, but exposes raw objects only through internal APIs and adds about 1 MB.
pdf-lib exposes the object graph as a public API, but has not been released since 2021.
`@cantoo/pdf-lib` is a maintained fork of it (MIT, same API, regular releases in 2026) that also supports encryption.
Full font libraries (fontkit, opentype.js) parse far more than we need, and choke on the stripped subsets that PDFs contain.

## Decision

We use **`@cantoo/pdf-lib`**, pinned to an exact version (2.11.1).
We use only its parser (`PDFDocument.load` with `updateMetadata: false`, `ignoreEncryption: true`), its object model and `decodePDFRawStream`.
We never use it to write or modify documents.

We read the font programs with **our own small, bounds-checked parsers** in `src/app/analysis/`:

- `sfnt.ts`: table directory, `OS/2`, `name`, `maxp`, `loca`, `ttcf` collections and `OTTO` fonts;
- `cff.ts`: header, INDEXes and Top DICT;
- `type1.ts`: cleartext part and PFB header.

The analysis is a pure function, `analyzePdf(bytes) → FontReport`. It has no Angular imports, so it runs unchanged in a Web Worker and in Node (Vitest).

## Consequences

+ Object streams, xref streams, sequential object recovery and Flate, LZW, ASCII85 and RunLength decoding come from a tested library.
+ The font parsers (with the byte reader and fsType decoding) stay under 600 lines, never throw on truncated tables (a problem becomes a warning), and are unit-tested with synthetic bytes, without fixture files.
+ The same code runs in the browser worker and in Node tests.
+ Decrypting PDFs with an empty user password is a small future step: the library supports it.
− The worker bundle weighs about 620 KB (220 KB compressed). The fork pulls in dependencies we do not need for parsing (culori, node-html-better-parser, which is CommonJS).
− A fork has a smaller community than upstream pdf-lib. The pin and the integration tests limit the risk of a regression when upgrading.
− Our parsers deliberately read little: no glyph names, no `cmap`, no CFF2 Top DICT, no Type 1 CharStrings count.
