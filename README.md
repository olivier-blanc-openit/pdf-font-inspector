# pdf-font-inspector

Drop a PDF and see which fonts it uses and how each one is stored: **subset**, **fully embedded**, **Type 3** drawings, or **not embedded**.
For embedded fonts, it also shows:

- the embedding permissions (`OS/2.fsType`);
- the copyright and license notices;
- the glyph counts;
- the characters included.

**Everything runs in the browser: the PDF never leaves your computer.**

Live site: <https://olivier-blanc-openit.github.io/pdf-font-inspector/> (desktop, laptop screen).

## Run it

Node 22.22.3+, 24.15+ or 26+. With [nvm](https://github.com/nvm-sh/nvm), `nvm install` then `nvm use` pick the version in `.nvmrc` (26).

```bash
nvm install && nvm use
npm ci
npm start          # dev server, http://localhost:4200
npm run preview    # production build (strict CSP) served on http://localhost:8080
npm test           # analyzer tests (Node) + app tests (jsdom)
```

Integration tests on real PDFs read private, git-ignored fixtures (PDFs and their expected results): see [test/fixtures/README.md](test/fixtures/README.md).
They are skipped when the fixtures are absent, as in CI.

## Deploy

Every push to `main` runs [.github/workflows/deploy.yml](.github/workflows/deploy.yml): install, test, build, publish to GitHub Pages.
One-time setup: **Settings → Pages → Source: GitHub Actions**.

Dependabot proposes weekly updates (npm and GitHub Actions, [.github/dependabot.yml](.github/dependabot.yml)) and security fixes.
Minor and patch updates are merged automatically once the tests pass; major updates wait for a review.
The site is also republished every Tuesday, so that merged updates go live.

## Privacy

- **In the tab**: the file is read in a Web Worker. Nothing is uploaded or stored, and there are no analytics, no cookies and no external resources.
- **Page CSP**: the production page sets `connect-src 'none'`.
- **Worker lockdown**: a meta CSP does not cover the worker, so the worker removes its own network APIs before loading the PDF library.
- **Check it yourself**: open the Network tab of the developer tools and drop a PDF.

## How it works

- `src/app/analysis/`: framework-free TypeScript.
  - `analyzePdf(bytes)` returns a JSON report.
  - [@cantoo/pdf-lib](https://github.com/cantoo-scribe/pdf-lib) parses the PDF.
  - Small in-house readers handle sfnt (`OS/2`, `name`, `maxp`, `loca`), CFF, Type 1 and ToUnicode.
- `src/app/report/`: the Angular 22 + Taiga UI 5 interface.
- Decisions: [docs/adr/](docs/adr/README.md).

## Limitations

- Encrypted PDFs are refused (decrypt a copy first, e.g. `qpdf --decrypt`).
- "Pages" means the pages that *declare* the font; content streams are not parsed.
- Subsets are detected by their `ABCDEF+` prefix, as `pdffonts` does.
- `fsType` comes from `OS/2` only. A Type 3 font, a bare CFF font or a subset without `OS/2` has none. It is a technical flag, not the license: the report is not legal advice.
- Characters come from the ToUnicode map. For a complete font, the map usually lists only the characters used.
- Metadata comes from the Info dictionary only, not XMP.

Compared with `pdffonts`, the tool finds the same font objects on the reference files. It groups them by font, treats Type 3 as a separate category, and lists fonts that no page uses.

## License

[MIT](LICENSE). Third-party components are listed in `3rdpartylicenses.txt`, served with the site:

- Angular (MIT);
- Taiga UI (Apache-2.0);
- `@cantoo/pdf-lib` (MIT);
- Poppins and Nunito Sans (OFL 1.1).

The favicon was generated with Gemini from [docs/favicon-prompt.md](docs/favicon-prompt.md).
