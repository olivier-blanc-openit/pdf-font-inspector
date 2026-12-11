# Design pass — plan

Status: agreed on 2026-12-11, after reviewing the first version in the browser.
This plan extends [PLAN.md](PLAN.md) for the UI only. The analyzer does not change.

## 1. Problems found in the first version

- **KPI tiles**:
  - the colored band on top of each tile looks generated;
  - the labels are too small and too light;
  - the tiles are not in a meaningful order;
  - the relation between the numbers is unclear. In R20, "5 Type 3" next to "6 fonts" raises the question "where is the sixth one?".
- **Document section**: the multi-column grid wraps long values (Creator) in the middle.
  The section is a list of key/value pairs and must look like one.
- **Font cards**: the four-column grid is hard to scan.
- **Technical terms** (subset, Type 3, fsType, ToUnicode, CIDFontType2…) are not explained where they appear.
- **"How to read this report"**: the fact that it is needed at all shows that the UI does not explain itself. It is also placed at the end, after the content it explains.
- **Privacy and legal notices** sit in the footer, where nobody reads them.

## 2. Decisions

| Topic | Decision | Why |
|---|---|---|
| Method | Mockup in **Claude Design** first. The owner validates it, then the implementation goes on branch `feat/design`. Screenshots at 1440 × 900, light and dark, before the merge. | The owner's choice. |
| Target screen | **Desktop only, laptop size (1440 × 900, about 800 px of page under the browser bar)**. No responsive layout; the page must still not break below 1280 px (horizontal scroll inside the table box is acceptable). **Above the fold**: the verdict, the counts and the whole font table for a typical poster (up to about 8 fonts). | The owner's request: the result and the KPIs must be visible without scrolling. |
| Header | One row: app name, the **analyzed file and its facts** (name, pages, PDF version, size), an "Open another PDF" button, the theme switch. The large drop zone appears only on the empty screen; on a report, dropping a file anywhere still works. | Saves the vertical space the drop zone took above the result. |
| Mockup data | **Fictional data** with the same structure as R20: 6 fonts in 7 objects (5 Type 3, one of them in 2 objects, 1 CIDFontType2 subset). No client file name, font name or copyright. | The client PDFs must not leave the machine. |
| Unit of "font" | Unchanged: one font = one full name (prefix included) + one PDF type + one storage category. PDF objects are shown only in the details. | No answer from the owner; the recommended option is kept. The owner can still change it. |
| Summary | **Two columns side by side**: on the left, the figures; on the right, the verdict box. **One sentence with the figures, no tiles**. Line 1: the total in large type ("6 fonts"), then its breakdown in a fixed order: subsets · Type 3 · fully embedded · not embedded. Each term has a tooltip, and the counts add up to the total. A category at 0 is shown dimmed, not hidden. On the right, the verdict as **separate lines**, each with its consequence: "All fonts travel with the file → It looks the same everywhere", then one line per storage category present ("1 subset font file, holding only the glyphs used here → No alert", "5 Type 3 fonts: no font file, only drawings of the glyphs → No alert"), with that category's alerts. | Answers the "5 Type 3 but 6 fonts?" question. Labels in bold, at body size or larger. |
| Verdict wording | Separate **rendering** from **extraction**. Rendering: "All fonts travel with the file: it looks the same everywhere", or which fonts do not. Extraction: "Extractable: N subset font file(s), holding only the glyphs used here; N full font file(s); the Type 3 fonts contain no font file". The old "All fonts are embedded as subsets or Type 3 outlines" goes. | The owner read the old sentence as "no font can be extracted", which is wrong: a subset program can be extracted, though only partially. |
| Font list | **A table, one row per font**: Font · Storage · Permissions (fsType) · License · Pages · Alerts. The PDF type (Type 0 · TrueType…) is a small second line under Storage, except for Type 3 where it would repeat the storage; it is also in the details. The owner asked what separates Storage from PDF type: Storage is what matters to everyone (does the font travel with the file?), the PDF type is a technical detail. Every column header has a tooltip. Clicking a row (or a disclosure button, keyboard accessible) unfolds a key/value list: copyright, trademark, manufacturer, license, URL, glyphs, encoding, ToUnicode, program size, tables, PDF objects. | The owner asked for tooltips on columns. A table can be scanned and compared. |
| Key/value lists | Document metadata and the details of a row: **one column, label on the left, value on the right**. The value wraps inside its own column. | The owner: "it is a collection of key/value pairs". |
| Help | **Contextual only**: tooltips on terms, column headers and values. For example, fsType 0 shows "Installable: may be embedded and installed". The "How to read" section is removed. One short line under the table explains the `ABCDEF+` prefix. | The owner: a long how-to is a symptom of bad UX. |
| Tooltips | Taiga `tuiHint`. Opens on hover and on keyboard focus; the trigger is focusable; tap on touch screens. The text is also exposed via `aria-describedby`. A dotted underline marks a term that has a tooltip. | Accessible; no tooltip carries information that is not available otherwise. |
| License | A **License** column. When the program has `name` ID 13 or 14, show it (a link if it is a URL). Otherwise: "Not stated in the file". The tooltip explains that the license is in the contract with the foundry, and lists the available clues (copyright, manufacturer; for a Type 3, only the name). No guessing of foundries. | The owner's choice. The PDF itself never declares a license. |
| Notices | A **one-line band under the header**, on every screen: "Runs entirely in your browser: no upload, no tracking, no cookies. Free software (MIT)." and "This report describes the file's technical content; it is not legal advice about font licenses." The footer is removed. | The owner's request: "at the top". |
| Colors | No decorative colored bands. Color only for status (alerts, verdict) and for small category markers next to the category names. | The owner: "awful AI band". |

## 3. Out of scope

Changes to the analyzer, exports, translations, guessing licenses.

## 4. Success criteria

1. The owner validates the Claude Design mockup before any code is written.
2. On R20: the summary says "6 fonts" followed by a breakdown that adds up to 6, in the order subsets · Type 3 · fully embedded · not embedded.
3. Every column header and every technical term has a tooltip, reachable with the keyboard.
4. The Document section and the row details are single-column key/value lists. No value is cut by a column at desktop width.
5. No "How to read" section remains.
6. At 1440 × 900, the verdict, the counts and the font table of the reference PDFs are visible without scrolling. Down to 1280 px wide, nothing overlaps.
7. The light and dark themes are both checked; text contrast meets AA.
8. The existing tests still pass; the component tests cover the summary sentence (counts adding up) and the "Not stated in the file" license fallback.

## 5. Risks

| Risk | Mitigation |
|---|---|
| A long font list pushes the table below the fold | The summary stays above the table; the table header is sticky inside the page; rows stay single-line (secondary info goes to the details). |
| Tooltips unreachable on touch screens | Triggers are buttons (tap opens); essential information is never only in a tooltip. |
| The owner disagrees with the kept "font" unit | Stated in the mockup's notes; it can be changed before implementation. |
