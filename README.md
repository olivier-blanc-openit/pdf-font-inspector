# pdf-font-inspector

A desktop web tool (designed for a laptop screen) that lists the fonts of a PDF and shows how each one is stored:
embedded as a **subset**, **fully embedded**, drawn as **Type 3** outlines, or **not embedded**.
For embedded TrueType and OpenType programs, it also shows the embedding permissions (`OS/2.fsType`)
and the copyright, trademark, manufacturer and license notices of the `name` table.
For bare CFF and Type 1 programs, it shows their Notice and Copyright.

Everything runs in the browser. **The PDF never leaves your computer.**

The rationale and the detailed specification are in [docs/PLAN.md](docs/PLAN.md).
The structural choices are recorded in [docs/adr/](docs/adr/README.md).

## Use it locally

Requirements: Node.js 22.22.3+, 24.15+ or 26+ (the versions Angular 22 supports; `.nvmrc` selects 26, the current LTS, for nvm and CI), and npm.

```bash
npm ci
npm start            # development server on http://localhost:4200
```

To try the production build (strict CSP, relative base URL) the way GitHub Pages will serve it:

```bash
npm run preview      # builds, then serves on http://localhost:8080 (another port: npm run preview -- 9000)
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

- **Header**: the analyzed file (name, pages, PDF version, size) and an "Open another PDF" button, then a one-line privacy and legal notice.
- **Summary**, above the fold on a laptop screen:
  - on the left, the number of fonts and its breakdown, which adds up: subsets, Type 3, fully embedded, not embedded;
  - on the right, the verdict line by line: whether the file looks the same everywhere, then one line per storage category, with what it means (for example, what can be extracted) and its alerts.
- **Font table**, one row per font. Font objects that share a name, PDF type and storage form one row. The columns are:
  - Font;
  - Storage, with the PDF type underneath;
  - Permissions (fsType);
  - License, only when at least one font declares one in its `name` table (IDs 13 and 14): the PDF itself never states a license;
  - Pages;
  - Alerts.

  A row unfolds into a key/value list: copyright, trademark, manufacturer, license and URL (when declared), fsType, glyph counts (including the glyphs that really have outlines in a subset), the **characters included** (from the ToUnicode map, grouped by Unicode block, with their U+XXXX values), program stream and size, PDF type, encoding, ToUnicode, sfnt tables (each one explained in a tooltip) and PDF objects.
- **Document**: the Info dictionary as a key/value list.
- **Alerts**:
  - red: a font whose `fsType` says "restricted license" (2) is embedded;
  - orange:
    - a font is not embedded;
    - a font is subset although `fsType` forbids subsetting (0x0100);
    - text cannot be mapped to Unicode (no ToUnicode map, and no standard encoding or Unicode CMap to fall back on).
- **Contextual help**: every column header, storage value, permission and technical term has a tooltip (hover or keyboard focus), also exposed to screen readers. There is no separate "how to read" page.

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
| Granularity | One line per font object | One row per font (name + type + storage); objects listed in the details |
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
  - TrueType: `maxp.numGlyphs`, split into drawn glyphs and empty slots (from `loca`), e.g. "2184 glyphs (2 drawn, 2182 empty slots)" for a subset that keeps the original glyph numbers;
  - CFF: the CharStrings count;
  - Type 1: not counted, because the CharStrings are encrypted;
  - CFF2: only the version is read.
- **Characters** come from the font's ToUnicode map. For a subset or a Type 3 font, they are the characters in the file. For a complete font, the map often lists only the characters used in the document; the font's own coverage (its `cmap` table) is not read. Without a ToUnicode map, the characters are reported as unknown.
- **Metadata**: the Info dictionary only, not XMP. A PDF names the software that made it (Creator, Producer), never the computer or a license.
- **Damaged files**: the parser reads objects sequentially and recovers from a broken cross-reference table.
  A truncated file that lost its catalog is still inventoried, but without pages. A file with no readable object is reported as unreadable.
- **Memory**: the whole file is loaded in the tab. Above 100 MB, the tool asks for confirmation first.
- `npm audit` reports a moderate issue in `minimatch`. It is pulled in by Taiga UI's schematics (`ng-morph`), a development-time tool, and is not part of the built site.

## Deploy to GitHub Pages

The production build is a static folder (`dist/pdf-font-inspector/browser`) with a relative base URL,
so it works under `https://<user>.github.io/pdf-font-inspector/`, or any other sub-path, as is.

### What is automated

[.github/workflows/deploy.yml](.github/workflows/deploy.yml) runs on every push to `main`,
and on demand (**Actions → Deploy to GitHub Pages → Run workflow**):

1. The `build` job, with read-only access to the repository:
   - installs Node from [.nvmrc](.nvmrc) and restores the npm cache;
   - runs `npm ci`, then `npm test` (the integration tests skip themselves without the private PDFs);
   - runs `npm run build` and uploads `dist/pdf-font-inspector/browser`, plus `3rdpartylicenses.txt`, as the Pages artifact.
2. The `deploy` job, the only one allowed to publish, deploys that artifact to the `github-pages` environment.

A failing test stops the deployment. A deployment in progress is never cancelled: a newer push waits for it.
GitHub only lets `main` deploy to the `github-pages` environment, so running the workflow from another branch fails at the `deploy` job.

No `404.html` and no `.nojekyll` are needed: the app has no routes, and an Actions deployment does not run Jekyll.

### One-time manual steps

1. Create an empty repository on GitHub, for example `pdf-font-inspector`, without a README, license or `.gitignore` (they are already here).
   GitHub Pages on a private repository needs a paid plan.
2. Add it as a remote and push `main`:

   ```bash
   git remote add origin git@github.com:<user>/pdf-font-inspector.git
   git push -u origin main
   ```

3. In the repository, open **Settings → Pages → Build and deployment** and set **Source** to **GitHub Actions**.
4. If the first run (started by the push) failed because Pages was not enabled yet, re-run it: **Actions → Deploy to GitHub Pages → Re-run all jobs**.
   The site is then at `https://<user>.github.io/pdf-font-inspector/`, and the run summary links to it.
5. Optionally, add a link to the source repository in the page footer.

## License

[MIT](LICENSE): permissive and short, and the same license as the PDF library (`@cantoo/pdf-lib`), so the code can be reused freely, including in-house.

Third-party components:

- Angular (MIT);
- Taiga UI and its icons (Apache-2.0);
- `@cantoo/pdf-lib` and its dependencies (MIT);
- Poppins and Nunito Sans (SIL Open Font License 1.1, via `@fontsource`).

The production build writes their notices to `3rdpartylicenses.txt`, which the deployed site serves next to `index.html`.

No code, name or visual identity was taken from Wakamai Fondue, which only inspired the approach: drop a file, everything is analyzed locally, and the result is explained in plain terms.
