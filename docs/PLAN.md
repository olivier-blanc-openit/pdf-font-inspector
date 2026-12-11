# pdf-font-inspector — project plan

Status: agreed on 2026-12-10, after a clarification interview. This file replaces the initial brief.
Where a decision changes the brief, the change is marked **(changed)**.

## 1. Goal

A static web tool, published on GitHub Pages, that runs **entirely in the browser**.
You drop one PDF and get an inventory of its fonts and of the way each one is stored in the document.
It works like a font-inspection tool for a single file (in the spirit of Wakamai Fondue, but with no shared name, code or visual identity),
with a sober, dense, "corporate" look that a communications manager and a developer can both read.

Its purpose is an **inventory with alerts**: neutral facts for each font, plus visible flags when something needs attention (see §4).

## 2. Decisions

| Topic | Decision | Why |
|---|---|---|
| UI language | **English only (changed)**. No i18n layer. | The owner's decision. Keeping one language keeps the code simple. |
| Documentation | README, ADR and this plan in English. Commit messages in French. | Public GitHub repository. Commits follow the owner's habit. |
| Exports | **None (changed)**: no Markdown report, no JSON download, no copy button. | The owner's decision. The JSON report still exists internally (the analyzer's output). |
| Files per run | One PDF. Dropping another replaces the report. | Simple mental model. |
| Glyph preview | None: text only. | Subsets and Type 3 fonts make previews unreliable. |
| Framework | **Angular 22 + Taiga UI 5 (changed from "plain HTML/JS")**: standalone components, zoneless, signals, OnPush, `@if`/`@for`. | The owner's stack. Taiga provides accessible components. |
| Visual identity | OpenIT palette from `~/Developer/my/sagex/frontend/src/style.css`: primary `#3A7CA5` (scale 50–900), navy `#495E7E` (scale 50–900), body text `#525252`. Headings in Poppins, body in Nunito Sans (both OFL, self-hosted via `@fontsource`). Green, orange and red are used only for statuses. | The owner's choice. Self-hosting keeps the "no network" promise. |
| Theme | Follows the system (`prefers-color-scheme`), with a toggle (system / light / dark) remembered in `localStorage` (wrapped in try/catch). | The owner's choice. |
| PDF library | **`@cantoo/pdf-lib` (changed from pdf-lib)** (MIT, maintained fork of pdf-lib), pinned to an exact version. Used only for parsing, object access and stream decoding. | The owner's choice: maintained, same API. Compared in the ADR. |
| Font parsers | Own code: sfnt (DataView: table directory, `OS/2`, `name`, `maxp`), CFF (header, Name INDEX, Top DICT, String INDEX, CharStrings count), Type 1 (cleartext part). | Small, bounds-checked, testable without fixtures. |
| Where the analysis runs | Pure TypeScript `analyzePdf(bytes): FontReport`, with no Angular imports, executed in a **Web Worker**. | The UI stays responsive on large PDFs, and the analysis is testable in Node. |
| Large files | No hard limit. Above 100 MB, a confirmation warns that the analysis may be slow. | Big print PDFs exist. |
| Encrypted PDFs | Detected (`/Encrypt` in the trailer) and **refused**, with a clear message suggesting `qpdf --decrypt in.pdf out.pdf`. | Decrypting means implementing RC4/AES; @cantoo/pdf-lib may make this possible later. |
| Privacy guarantee | A strict CSP `<meta>` in the production `index.html`: `default-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'`, plus the minimum needed for scripts, styles, fonts and workers. Critical-CSS inlining is turned off so that no inline script is needed. | Even a bug or a compromised dependency cannot send the PDF anywhere. GitHub Pages cannot set headers, hence a meta tag. |
| License | **MIT**. | Permissive, same license as the PDF library. |
| Repository layout | A single Angular app at the repository root. The analyzer lives in `src/app/analysis/` (framework-free), the UI in `src/app/report/` and `src/app/shell/`. `reference/` stays as it is. | Simplest layout. |
| Deployment | **GitHub Pages, deployed by GitHub Actions** (first postponed, now done): `.github/workflows/deploy.yml` runs `npm ci`, `npm test` and the production build on every push to `main`, then publishes with the official Pages actions. The build uses `--base-href ./` so that it works under a sub-path. Creating the repository and enabling Pages stay manual (see the README). | No server and no secret to manage; a failing test blocks the deployment. |

## 3. What the report shows

### 3.1 Header
- **Verdict** in one sentence, with four categories:
  - **subset**: font program embedded, name with a `ABCDEF+` prefix (ISO 32000-1 §9.6.4);
  - **fully embedded**: program embedded, no prefix;
  - **Type 3**: glyphs drawn as vector procedures, no font program, whatever the prefix;
  - **not embedded**.
  Examples: "All 3 fonts are Type 3 or subsets", "2 fonts are not embedded".
  Alerts (§4) are summarized next to the verdict.
- **Counters**: distinct fonts per category, number of font objects, number of alerts.
- **Document metadata**: Title, Author, Subject, Creator, Producer, creation and modification dates (shown as ISO dates), page count, PDF version (from the header, overridden by the catalog's `/Version` if higher), file size, file name.

### 3.2 Fonts
- **Grouping**: one card per (full name including the prefix, PDF subtype). The card says "N objects".
  A collapsible detail lists each object: object number, glyph count, encoding, ToUnicode, pages.
  Example: `BAAAAA+NeoSansLTStd-Roman` (Type 3) shows 2 objects with 28 and 66 glyphs.
- **Name**: `/BaseFont`, otherwise the FontDescriptor's `/FontName` (the case of Skia's Type 3 fonts), otherwise "(unnamed font, object N)".
  The prefix is shown separately from the PostScript name.
- **PDF type**: Type1, MMType1, TrueType, Type3, or Type0 with its descendant CIDFontType0 or CIDFontType2.
- **Embedding**: one of the four categories above, plus the stream holding the program:
  FontFile (Type 1), FontFile2 (TrueType), or FontFile3 with its `/Subtype` (Type1C, CIDFontType0C, OpenType).
  For Type 0 fonts, the program is read from the descendant's FontDescriptor.
- **Type 3 fonts**: number of `CharProcs`, and a note that no font program exists.
- **Encoding**: a name (`WinAnsiEncoding`, `Identity-H`…), "custom (Differences)", an embedded CMap with its `/CMapName`, or "built-in".
- **ToUnicode**: present or absent.
- **Pages** (the owner chose "declared anywhere"): a font is attached to page N if it is reachable from that page through:
  - its `/Resources`, including resources inherited from the `/Pages` tree;
  - form XObjects, recursively, with cycle protection;
  - the resources of Type 3 fonts;
  - the appearance streams of its annotations (`/AP` with the N, R and D entries, including state sub-dictionaries).
  Fonts not reachable from any page (for example AcroForm `/DR` fonts or orphans) are listed with "not attached to any page".
  Pages are shown as compact ranges (1–4, 7).
- **Program size**: decoded size, and stored size when it differs.
- **TrueType / OpenType programs** (sfnt, including `OTTO`; for `ttcf`, the first font):
  - `OS/2.fsType`, decoded:
    - usage permissions: 0 installable, 2 restricted (embedding forbidden), 4 preview & print, 8 editable;
    - flags: 0x100 no subsetting, 0x200 bitmap embedding only;
    - unknown bits are shown raw.
  - `name` table IDs 0 (copyright), 7 (trademark), 8 (manufacturer), 13 (license), 14 (license URL), plus 1, 2 and 4 for context.
    Preferred record: Windows Unicode English (3/1/0x409), then any Windows record, then Mac Roman English (1/0/0), then Unicode (platform 0).
  - Glyph count: `maxp.numGlyphs`.
  - Table list. Missing `OS/2`, `name`, `cmap` or `post` is flagged as information: subset programs may legally omit them (ISO 32000-1 §9.9), and then fsType is "unknown".
  - For an `OTTO` font, the `CFF ` table is also parsed (see below).
- **Bare CFF** (Type1C, CIDFontType0C): no `OS/2` table, so "fsType not available (CFF has no OS/2 table)".
  The report shows the Top DICT Notice (SID op 1), Copyright (op 12 0), FullName and FamilyName,
  whether the font is CID-keyed (ROS, op 12 30), and the glyph count from the CharStrings INDEX.
- **Type 1 programs** (FontFile): `/FontName`, `/Notice`, `/Copyright`, `/FullName` and `/FamilyName`, read from the cleartext part (`Length1`).
  A PFB segment header, if any, is stripped.

### 3.3 How to read this report
A static section that explains subsets and the prefix, Type 3 fonts, the four fsType permission levels and their flags, ToUnicode, the four embedding categories, and why some subset programs lack `OS/2` or `name`.

### 3.4 States
- **Empty**: the drop zone (drag and drop, plus a keyboard-accessible "Choose a PDF" button) and a privacy statement.
- **Analyzing**: a progress indicator, announced via `aria-live`.
- **Errors**, each with a plain-language message:
  - not a PDF (no `%PDF-` header in the first 1024 bytes);
  - encrypted PDF;
  - corrupted or unreadable PDF;
  - a worker failure.
- **No fonts**: "This PDF contains no font objects. Text may have been converted to outlines, or the document contains only images."
- **Per-font warnings**: a stream that cannot be decoded or a malformed program does not stop the analysis. The font card shows a warning.

## 4. Alerts

| Severity | Condition |
|---|---|
| Red | An embedded program has `fsType` usage = 2 (restricted license: embedding forbidden). |
| Orange | The font is not embedded (this includes the standard 14 fonts such as Helvetica or Times). |
| Orange | The font is a subset although `fsType` has bit 0x100 (no subsetting). |
| Orange | No `/ToUnicode` (text cannot be copied or searched reliably, which affects accessibility). For Type 3 and symbolic fonts, the alert text says so. |

Information notes, not alerts: OS/2 table missing, so fsType unknown; CFF without OS/2; font not attached to any page.

## 5. Architecture

```
src/
  index.html                 # CSP meta added in the production configuration
  styles.scss                # OpenIT palette mapped onto Taiga CSS variables, @fontsource imports
  app/
    analysis/                # framework-free TypeScript
      model.ts               # FontReport, FontEntry… (JSON-serializable)
      analyze-pdf.ts         # bytes → FontReport (uses @cantoo/pdf-lib)
      pdf-walk.ts            # page tree, resources, XObjects, annotations, Type 3 resources
      sfnt.ts                # table directory, OS/2, name, maxp
      cff.ts                 # Top DICT, String INDEX, CharStrings count
      type1.ts               # cleartext dictionary
      fstype.ts              # fsType decoding
      text.ts                # sanitizing of untrusted strings (control chars, length cap)
      analysis.worker.ts     # postMessage({buffer}) → {report} | {error}
      *.spec.ts
    analysis.service.ts      # wraps the worker; state as signals: idle | analyzing | done | error
    shell/                   # header, theme toggle, footer (privacy, license, source)
    report/                  # drop zone, summary, font cards, how-to-read
test/fixtures/private/       # client PDFs, git-ignored
```

- **Untrusted text**: values read from the PDF are untrusted. They are displayed only through Angular interpolation (escaped).
  `innerHTML` is never used with PDF data. Strings are stripped of control characters and capped at 2,000 characters.
- **Font identity**: a font object is identified by its indirect reference. A direct (inline) font dictionary gets a synthetic id.
  Inventory = every indirect object whose dictionary has `/Type /Font` and a top-level subtype (descendant CIDFonts are attached to their Type 0 parent), plus the direct font dictionaries found while walking the resources.
- **Robustness**: all binary reads are bounds-checked, and every font is analyzed in its own try/catch.

## 6. Tests

- **Runner**: Vitest. The analyzer has its own Node configuration (`vitest.analysis.config.ts`, environment `node`), because the integration tests read files from disk.
  Angular component tests use `ng test` (`@angular/build:unit-test`). `npm test` runs both.
- **Unit tests** (no fixture files; byte arrays built in memory):
  - fsType decoding (0, 2, 4, 8, 0x100, 0x200, unknown bits);
  - subset prefix detection;
  - sfnt `name`, `OS/2` and `maxp` reading, including a missing table and truncated or out-of-bounds data;
  - CFF Top DICT Notice and Copyright;
  - verdict and category computation;
  - page-range formatting.
- **Integration tests** on the client PDFs in `test/fixtures/private/` (git-ignored). They are **skipped** when the files are absent. Expected results:
  - `poster-b.pdf`:
    - 8 font objects (same object numbers as `pdffonts`: 4, 7, 10, 12, 16, 17, 18, 21);
    - NeoSansLTStd-Bold, -Roman, -Cn and -BoldCn are Type 3 subsets;
    - `EAAAAA+IconsRegular` is Type0/CIDFontType2, subset, FontFile2, fsType 0, copyright "Digitized data copyright (c) 2010 Example Foundry. Copyright (c) 2012 Another Foundry, Inc.";
    - `FAAAAA+IconsRegular` is Type 3;
    - the document has 23 pages, PDF 1.4, Producer "Skia/PDF m156".
  - `poster-c.pdf`:
    - Grotesk-Condensed, GroteskLTStd-Roman, GroteskLTStd-Bold, GroteskLT-Bold and GroteskLT are Type 3;
    - `FAAAAA+TransitSymbols` is CIDFontType2, subset, fsType 0, copyright starting with "Copyright (c) Example Transit Company" and containing 2005.
  - `poster-b2.pdf`:
    - the four NeoSans fonts are Type 3;
    - IconsRegular and IconsSuperscriptRegular are CIDFontType2 with fsType 0.
  - For all three: CharProcs counts equal those of `reference/polices_pdf.py`.
- **Manual comparison** with `pdffonts`: the differences are documented in the README.
- **Browser check**: dropping a file works; the layout holds at 400 px width with no horizontal scroll; light and dark themes; no network request during the analysis (Network panel).

## 7. Success criteria

1. All unit tests pass in Node without fixture files. The integration tests pass on the three client PDFs.
2. `ng build` produces a static `dist/` that works when served from a sub-path (`--base-href ./`) with the CSP active, and without console errors.
3. No network request after the page has loaded: CSP `connect-src 'none'`, checked in the browser.
4. Accessibility: the drop zone works with the keyboard, focus is visible, the status is announced via `aria-live`, contrast meets WCAG 2.2 AA in both themes, and headings form a coherent outline.
5. At 400 px width there is no horizontal page scroll; the cards stack in one column.
6. Every value read from the PDF is rendered as escaped text.

## 8. Git workflow

1. **Foundation, directly on `main`**: `.gitignore` (`.worktrees/`, `test/fixtures/private/`, `node_modules/`, `dist/`, `.angular/`), LICENSE, this plan, and the Angular skeleton.
2. Then **feature branches**, each developed in a worktree under `<repo>/.worktrees/<branch>`:
   - `feat/analyse` — analyzer and tests;
   - `feat/interface` — theme, worker, UI, CSP;
   - `docs/readme-adr` — README and ADR.
3. Before each merge: `git rebase --autosquash main` (fixups are absorbed, atomic commits are kept), then `git merge --no-ff` into `main`.
4. No remote and no push.

## 9. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Taiga UI 5 API drift from memory | Check component APIs against the installed package's typings. Keep Taiga usage to stable primitives (root, button, accordion/expand, badge, notification, loader). |
| CSP blocks something Angular or Taiga needs (inline styles, the worker, fonts) | `style-src 'self' 'unsafe-inline'` (Taiga sets inline styles), `worker-src 'self'`, `font-src 'self'`; critical-CSS inlining off. The CSP is applied only in the production build, because the dev server needs a WebSocket for live reload. Checked in the browser on the production build. |
| Unusual or broken PDFs (xref, object streams, inline fonts) | The parser recovers what it can; the analysis is per font with try/catch and warnings; "corrupted" is reported only when the document cannot be loaded at all. |
| Memory on huge PDFs | Warning above 100 MB; the analysis runs in a worker, so the UI survives. |
| Wrong verdict for a prefixed font whose program is not actually a subset | Same heuristic as pdffonts (the prefix). The "How to read" section explains it. |
| Client PDFs leaking | Kept in a git-ignored folder; never uploaded; the integration tests only read them locally. |

## 10. Out of scope (for now)

Decryption, glyph preview, multiple files, report exports, translations, XMP metadata, font licensing advice beyond reporting `fsType` and `name`.
