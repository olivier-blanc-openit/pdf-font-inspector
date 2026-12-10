# pdf-font-inspector

A web tool that lists the fonts of a PDF and shows how each one is stored:
embedded as a **subset**, **fully embedded**, drawn as **Type 3** outlines, or **not embedded**.
For embedded TrueType and OpenType programs, it also shows the embedding permissions (`OS/2.fsType`)
and the copyright, trademark, manufacturer and license notices of the `name` table.
For bare CFF and Type 1 programs, it shows their Notice and Copyright.

Everything runs in the browser. **The PDF never leaves your computer.**

The rationale and the detailed specification are in [docs/PLAN.md](docs/PLAN.md).
The structural choices are recorded in [docs/adr/](docs/adr/README.md).

## Use it locally

Requirements: Node.js 22 or later, and npm.

```bash
npm ci
npm start            # development server on http://localhost:4200
```

To try the production build (strict CSP, relative base URL) the way GitHub Pages will serve it:

```bash
npm run build
python3 -m http.server 8080 --directory dist/pdf-font-inspector/browser
# open http://localhost:8080/
```

Drop a PDF on the page, or use **Choose a PDF**. Dropping another file replaces the report.

## Privacy

- The file is read with the browser's File API and analyzed in a Web Worker in the same tab. Nothing is uploaded, stored or logged.
  There is no analytics, no cookie and no external resource: fonts and icons are self-hosted.
- The production page carries a Content-Security-Policy with `connect-src 'none'`: the page cannot open any network connection, even if a library tried to.
- A meta CSP does not cover a worker loaded from its own URL, and GitHub Pages cannot send CSP headers.
  To close that gap, the worker removes `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `WebTransport` and `importScripts` from its scope before the PDF library loads
  (see [src/app/workers/network-lockdown.ts](src/app/workers/network-lockdown.ts)).
- To check it yourself: open the developer tools, go to the **Network** tab, and drop a PDF.
  The only requests are the site's own static files (the worker script is fetched on the first analysis).
- The only thing stored locally is the theme choice (`localStorage`, key `tuiDark`), and only if you pick Light or Dark.

## What the report shows

- **Verdict**, with counters per storage category and alerts. The document metadata comes from the Info dictionary.
- **One card per font**. Font objects that share a name, PDF type and storage are grouped in one card.
  Each card shows:
  - storage: the program stream (`FontFile`, `FontFile2`, `FontFile3` with its `/Subtype`) and its format;
  - embedding permissions (fsType);
  - glyph counts, including the glyphs that really have outlines in a subset;
  - program size;
  - encoding, ToUnicode, and pages;
  - the `name` notices.

  The technical details list the sfnt tables, the missing tables, and each PDF object.
- **Alerts**:
  - red: a font whose `fsType` says "restricted license" (2) is embedded;
  - orange:
    - a font is not embedded;
    - a font is subset although `fsType` forbids subsetting (0x0100);
    - text cannot be mapped to Unicode (no ToUnicode map, and no standard encoding or Unicode CMap to fall back on).
- **How to read this report**: explains subsets, Type 3, fsType and the other terms.

Pages: a font is attached to page N when page N reaches it through:

- its resources (including inherited ones);
- form XObjects and tiling patterns, recursively;
- Type 3 font resources;
- graphics states;
- annotation appearance streams.

Fonts reached from nowhere (for example AcroForm defaults) are reported as "not attached to any page".

## Tests

```bash
npm test               # everything below
npm run test:analysis  # type-checks and tests the analyzer in Node (Vitest)
npm run test:app       # Angular component and service tests (ng test, Vitest + jsdom)
```

- **Unit tests** (always run, no fixture files): they cover the fsType decoding, the sfnt reader (`OS/2`, `name`, `maxp`, `loca`, collections, truncated data), the CFF reader (Top DICT, CharStrings) and the Type 1 cleartext reader.
  They also cover text sanitizing and dates, and `analyzePdf` on PDFs built in memory with pdf-lib.
  Those PDFs include standard, Type 3, Type 0/TrueType, CFF and Type 1 fonts; form XObjects, annotations, AcroForm and object streams; and encrypted, corrupted and truncated files.
  Synthetic font programs come from [test/helpers/font-builders.ts](test/helpers/font-builders.ts).
- **Component tests**: the analysis service (worker messages, stale answers, large files, worker crash), the app (report rendering, hostile HTML rendered as text), the formatting and the network lockdown.
- **Integration tests** on three real PDFs printed by Edge (Skia/PDF m156). They belong to a client, so they are **not in the repository**.
  Put them in `test/fixtures/private/` (git-ignored) or point `PDF_FIXTURES_DIR` at their folder.
  The tests are skipped when the files are absent. Their expected values were cross-checked with `pdffonts` and [reference/polices_pdf.py](reference/polices_pdf.py).

## Differences with `pdffonts` (poppler)

On the three reference PDFs, the tool finds exactly the same font objects (same object numbers, names and types) and the same ToUnicode flags. Per-page results match `pdffonts -f N -l N`. The differences are deliberate:

| | `pdffonts` | pdf-font-inspector |
|---|---|---|
| Granularity | One line per font object | One card per font (name + type + storage); objects listed in the details |
| Type 3 | `emb yes`, and `sub yes` if prefixed | A storage category of its own: there is no font program |
| Type 0 | `CID TrueType`, `CID Type 0C`… | `Type 0 / CIDFontType2`, plus the program stream (`FontFile2`, `FontFile3 /CIDFontType0C`…) |
| Encoding of Type 3 / Differences | `Custom` | `Custom (Differences)` or `BaseEncoding + Differences` |
| Fonts outside the page tree (AcroForm `/DR`, orphans) | Not listed (checked with poppler's `pdffonts` on a synthetic file) | Listed as "not attached to any page" (every indirect `/Type /Font` object is inventoried) |
| fsType, `name` notices, glyph counts, program size | Not shown | Shown |

Both tools use the same heuristic for subsets: the `ABCDEF+` prefix.

## Limitations

- **Encrypted PDFs are refused**, with a suggestion to run `qpdf --decrypt`. The PDF library could decrypt files that have an empty user password; this is not enabled yet.
- **"Used on page N" means "declared for page N"**. Content streams are not parsed, so a font that is declared but never drawn still counts.
- **Subset detection relies on the prefix**, like `pdffonts`. A producer that subsets without a prefix shows as "fully embedded".
- **fsType comes from the `OS/2` table only**, or from the optional `/FSType` key of a Type 1 font. Subsets that dropped `OS/2` and bare CFF programs give "unknown" or "not recorded".
  fsType is a technical flag, not the license: the report is not legal advice.
- **Glyph counts**:
  - TrueType: `maxp.numGlyphs`, plus the glyphs with outlines (from `loca`);
  - CFF: the CharStrings count;
  - Type 1: not counted, because the CharStrings are encrypted;
  - CFF2: only the version is read.
- **Metadata**: the Info dictionary only, not XMP.
- **Damaged files**: the parser reads objects sequentially and recovers from a broken cross-reference table.
  A truncated file that lost its catalog is still inventoried, but without pages. A file with no readable object is reported as unreadable.
- **Memory**: the whole file is loaded in the tab. Above 100 MB, the tool asks for confirmation first.
- `npm audit` reports a moderate issue in `minimatch`. It is pulled in by Taiga UI's schematics (`ng-morph`), a development-time tool, and is not part of the built site.

## Deploy to GitHub Pages (not done yet)

The production build is a static folder (`dist/pdf-font-inspector/browser`) with a relative base URL, so it works under `https://<user>.github.io/pdf-font-inspector/` as is.
What remains:

1. Create the GitHub repository, add it as a remote and push `main`.
2. Add a workflow (for example `.github/workflows/pages.yml`) that runs on `main`:
   - `actions/checkout`;
   - `actions/setup-node` (Node 22, npm cache);
   - `npm ci`;
   - `npm test` (the integration tests skip themselves without the private PDFs);
   - `npm run build`;
   - `actions/upload-pages-artifact` with `path: dist/pdf-font-inspector/browser`;
   - `actions/deploy-pages`.
3. In the repository settings, set **Pages → Source** to **GitHub Actions**.
4. Optionally, add a link to the source repository in the page footer.

No `404.html` and no `.nojekyll` are needed: the app has no routes, and an Actions deployment does not run Jekyll.

## License

[MIT](LICENSE): permissive and short, and the same license as the PDF library (`@cantoo/pdf-lib`), so the code can be reused freely, including in-house.

Third-party components:

- Angular (MIT);
- Taiga UI and its icons (Apache-2.0);
- `@cantoo/pdf-lib` and its dependencies (MIT);
- Poppins and Nunito Sans (SIL Open Font License 1.1, via `@fontsource`).

The production build writes their notices to `3rdpartylicenses.txt`.

No code, name or visual identity was taken from Wakamai Fondue, which only inspired the approach: drop a file, everything is analyzed locally, and the result is explained in plain terms.
