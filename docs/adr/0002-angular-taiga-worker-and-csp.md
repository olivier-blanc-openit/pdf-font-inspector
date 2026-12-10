# 0002 — Angular 22 + Taiga UI 5, analysis in a network-free worker, strict CSP

Status: **Adopted** (2026-12-10).

## Context

The initial brief asked for plain HTML and JavaScript.
The owner chose to build the UI with their usual stack instead (Angular, Taiga UI) and the OpenIT palette, with English as the only UI language.
The site will be static on GitHub Pages, which cannot send HTTP headers.

The central promise is that the PDF never leaves the computer.
Some client PDFs weigh tens of megabytes; parsing them on the main thread freezes the page.

## Decision

- **Angular 22**: standalone components, zoneless, signals, OnPush. We use **Taiga UI 5.36** for the root, theming, buttons, icons, the segmented control and the loader.
  The OpenIT palette is mapped onto Taiga's CSS variables in `src/styles.scss`. The fonts (Poppins, Nunito Sans) are self-hosted via `@fontsource`.
  Taiga's Google Fonts stylesheet is deliberately not included.
- **The analysis runs in a Web Worker** (`src/app/workers/analysis.worker.ts`). The file's `ArrayBuffer` is transferred, not copied.
  `AnalysisService` exposes the state as a signal and ignores answers for a file that has been replaced.
- **Privacy is enforced, not only promised**:
  - the production `index.html` (`src/index.prod.html`) carries a CSP meta tag: `connect-src 'none'`, same-origin scripts, styles, fonts and workers, `object-src 'none'`, `form-action 'none'`;
  - critical-CSS inlining is off, because it adds an inline `onload` handler;
  - a meta CSP does not apply to a worker loaded from its own URL, so the worker's first import removes `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `WebTransport` and `importScripts` from its scope.
- The production build uses `baseHref: ./`, so it can be served from any sub-path.

## Consequences

+ The UI stays responsive on large files. A worker crash (for example out of memory) becomes an error message, and a new worker is created for the next file.
+ A compromised or buggy dependency cannot send the PDF anywhere from the page, and the worker has no network API left.
+ The analyzer stays framework-free (see [0001](./0001-pdf-parsing-with-cantoo-pdf-lib.md)), so the UI framework can change without touching it.
+ Taiga provides accessible primitives and a system/light/dark theme mechanism (`TUI_DARK_MODE`) out of the box.
− A build step (`ng build`) is required before publishing, and so is a CI workflow for GitHub Pages.
− `style-src` must allow `'unsafe-inline'`, because Angular and Taiga set inline styles. `script-src` stays strict.
− The dev server (`src/index.html`) has no CSP, because live reload needs a WebSocket. Only the production build proves the policy.
− The worker lockdown is defense in depth, not a browser-enforced policy. A real CSP header would need a host other than GitHub Pages.
− Taiga's schematics pull in a dev-time dependency with a moderate `npm audit` advisory (`minimatch`). It is not part of the built site.
