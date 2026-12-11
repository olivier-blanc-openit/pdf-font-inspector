# Private integration fixtures

Real PDFs may belong to clients, so they are never versioned. Put them, with their expected results, in `test/fixtures/private/`, which is git-ignored.
You can also point `PDF_FIXTURES_DIR` at another folder.
`npm test` runs them when `expectations.json` is present, and skips them otherwise. CI has none.

`expectations.json`:

```json
{
  "files": [
    {
      "file": "poster.pdf",
      "document": { "pageCount": 1, "pdfVersion": "1.4" },
      "creatorPattern": "Edg/\\d+",
      "rows": [[4, "AAAAAA+Some-Font", "Type3", "type3", 39]],
      "summary": { "fontCount": 1, "objectCount": 1 },
      "verdict": "All fonts travel with the file",
      "noAlerts": true,
      "allFontsHaveCharacters": true,
      "fonts": [
        {
          "name": "AAAAAA+Some-Font",
          "match": { "toUnicode": true },
          "program": { "stream": "FontFile2" },
          "fsType": 0,
          "copyright": "Copyright (c) …",
          "copyrightPattern": "^Copyright",
          "pages": [1],
          "pageCount": 1,
          "tablesInclude": ["OS/2"],
          "charactersInclude": [65, 66]
        }
      ]
    }
  ]
}
```

- **`rows`** has one entry per font object: `[object number, name, subtype, category, glyph count]`. Compare it with `pdffonts`.
- **Every field is optional except `file`**. In `fonts`, select each font by `name` (it must be unique in the file) or by `objectNumber`.
