import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Static explanations of the report's vocabulary. */
@Component({
  selector: 'app-how-to-read',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <details class="guide" [open]="open">
      <summary><h2>How to read this report</h2></summary>
      <div class="content">
        <section>
          <h3>Four ways a font can be stored</h3>
          <dl>
            <dt><span class="pill" data-tone="subset">Subset</span></dt>
            <dd>
              Only the glyphs used in the document are embedded. The PDF standard marks subsets with a tag of six
              capital letters and a plus sign before the name, such as <code>EAAAAA+IconsRegular</code> (ISO 32000-1,
              §9.6.4). The tag only distinguishes subsets from one another: it is not part of the font's real name.
            </dd>
            <dt><span class="pill" data-tone="full">Fully embedded</span></dt>
            <dd>The whole font program is in the file and could be extracted from it.</dd>
            <dt><span class="pill" data-tone="type3">Type 3</span></dt>
            <dd>
              Each glyph is drawn with vector paths (a "glyph procedure"). There is no font program, so there are no
              embedding permissions or copyright notice to read. Browsers often print web fonts this way (Chrome and Edge
              via Skia, for example). Without a ToUnicode map, the text cannot be copied or searched.
            </dd>
            <dt><span class="pill" data-tone="not-embedded">Not embedded</span></dt>
            <dd>
              Only the font's name is in the file. Each reader sees the text in their own copy of the font, or in a
              substitute. The 14 standard PDF fonts (Helvetica, Times, Courier, Symbol…) are often left out this way.
            </dd>
          </dl>
        </section>

        <section>
          <h3>Embedding permissions (fsType)</h3>
          <p>
            TrueType and OpenType fonts declare what their license allows in the <code>fsType</code> field of their
            <code>OS/2</code> table:
          </p>
          <dl>
            <dt><code>0</code> Installable</dt>
            <dd>The font may be embedded, and even installed by the reader.</dd>
            <dt><code>2</code> Restricted license</dt>
            <dd>The font must not be embedded without the owner's permission. The report flags it in red.</dd>
            <dt><code>4</code> Preview &amp; print</dt>
            <dd>The font may be embedded to view and print the document, which is then read-only.</dd>
            <dt><code>8</code> Editable</dt>
            <dd>The font may be embedded, and the document may be edited.</dd>
            <dt><code>0x0100</code> No subsetting</dt>
            <dd>If embedded, the whole font must be embedded, not a subset.</dd>
            <dt><code>0x0200</code> Bitmap only</dt>
            <dd>Only the bitmaps contained in the font may be embedded.</dd>
          </dl>
          <p>
            fsType is a technical flag, not the license itself: the license text (see "License" and "License URL") and
            your contract with the foundry prevail. Subsetting tools often drop the <code>OS/2</code> and
            <code>name</code> tables, and bare CFF programs never have them: in that case the permissions are unknown.
          </p>
        </section>

        <section>
          <h3>Other terms</h3>
          <dl>
            <dt>PDF type</dt>
            <dd>
              How the PDF refers to the font: Type 1, TrueType, Type 3, or Type 0 (composite fonts, with a CIDFontType0
              or CIDFontType2 descendant, used for large character sets and by most modern software).
            </dd>
            <dt>Program</dt>
            <dd>
              The embedded font file: <code>FontFile</code> (Type 1), <code>FontFile2</code> (TrueType) or
              <code>FontFile3</code> (CFF, or OpenType).
            </dd>
            <dt>ToUnicode map</dt>
            <dd>Tells readers which characters the glyphs stand for, so that text can be copied, searched and read aloud.</dd>
            <dt>Objects</dt>
            <dd>
              A PDF can contain the same font several times (for instance one subset per part of the document). They are
              grouped in one card; "Technical details" lists each object.
            </dd>
            <dt>Glyphs "with outlines"</dt>
            <dd>
              Subsets often keep every glyph slot of the original font but empty the unused ones: only the glyphs with
              outlines are really in the file.
            </dd>
          </dl>
        </section>
      </div>
    </details>
  `,
  styles: `
    .guide {
      border: 1px solid var(--app-border);
      border-radius: 0.75rem;
      background: var(--app-surface);
    }
    summary {
      cursor: pointer;
      padding: 1rem 1.25rem;
      list-style-position: inside;
    }
    summary h2 {
      display: inline;
      font-size: 1.0625rem;
    }
    .content {
      display: grid;
      gap: 1.25rem;
      padding: 0 1.25rem 1.25rem;
      max-width: 52rem;
    }
    h3 {
      font-size: 0.9375rem;
      margin-block-end: 0.5rem;
    }
    p {
      margin: 0 0 0.5rem;
      color: var(--tui-text-secondary);
    }
    dl {
      display: grid;
      grid-template-columns: minmax(8rem, max-content) 1fr;
      gap: 0.5rem 1rem;
      margin: 0 0 0.5rem;
    }
    dt {
      font-weight: 700;
    }
    dd {
      margin: 0;
      color: var(--tui-text-secondary);
    }
    @media (max-width: 36rem) {
      dl {
        grid-template-columns: 1fr;
        gap: 0.25rem;
      }
      dd {
        margin-block-end: 0.5rem;
      }
    }
  `,
})
export class HowToRead {
  protected readonly open = false;
}
