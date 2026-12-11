import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TuiIcon } from '@taiga-ui/core';
import { FontGroup } from '../analysis/model';
import { formatPageRanges, pdfTypeLabel, fsTypeLabel, glyphLabel, programLabel, safeUrl, sizeLabel } from './format';
import { CHARACTERS_HELP, GLOSSARY, sfntTableHelp } from './glossary';
import { CharacterRow, characterRows } from '../analysis/unicode';
import { Term } from './term';

interface Row {
  readonly label: string;
  readonly value: string;
  readonly help?: string;
  readonly href?: string | null;
  readonly mono?: boolean;
  /** Table tags, each with its own tooltip. */
  readonly tags?: readonly { tag: string; help: string }[];
  /** Characters as table rows; blockSpan > 0 on the first row of each Unicode block. */
  readonly characterRows?: readonly (CharacterRow & { blockSpan: number })[];
}

/** Marks the first row of each block with the number of rows it spans. */
function withBlockSpans(rows: CharacterRow[]): (CharacterRow & { blockSpan: number })[] {
  return rows.map((row, index) => {
    if (index > 0 && rows[index - 1].block === row.block) return { ...row, blockSpan: 0 };
    let span = 1;
    while (rows[index + span]?.block === row.block) span += 1;
    return { ...row, blockSpan: span };
  });
}

/** Everything known about one font, as a single-column key/value list. */
@Component({
  selector: 'app-font-details',
  imports: [TuiIcon, Term],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (alert of group().alerts; track alert.code) {
      <p class="alert" [attr.data-tone]="alert.severity">
        <tui-icon icon="@tui.triangle-alert" aria-hidden="true" />
        <span><span class="visually-hidden">{{ alert.severity === 'danger' ? 'Critical:' : 'Warning:' }} </span>{{ alert.message }}</span>
      </p>
    }
    <dl class="kv">
      @for (row of rows(); track row.label) {
        <dt>
          @if (row.help) {
            <app-term [help]="row.help">{{ row.label }}</app-term>
          } @else {
            {{ row.label }}
          }
        </dt>
        <dd [class.mono]="row.mono" class="multiline">
          @if (row.tags) {
            <span class="tags">
              @for (item of row.tags; track item.tag; let last = $last) {
                <app-term [help]="item.help">{{ item.tag }}</app-term>@if (!last) {<span>, </span>}
              }
            </span>
          } @else if (row.characterRows) {
            {{ row.value }}
            @if (row.characterRows.length) {
              <table class="chars">
                <thead>
                  <tr>
                    <th scope="col">Unicode block</th>
                    <th scope="col">Code points</th>
                    <th scope="col">Characters</th>
                  </tr>
                </thead>
                <tbody>
                  @for (range of row.characterRows; track range.codePoints) {
                    <tr [class.block-start]="range.blockSpan > 0">
                      @if (range.blockSpan > 0) {
                        <th scope="row" [attr.rowspan]="range.blockSpan">{{ range.block }}</th>
                      }
                      <td class="code-points">{{ range.codePoints }}</td>
                      <td class="glyphs">
                        @for (char of range.characters; track $index; let last = $last) {
                          <span class="glyph" [class.glyph_named]="char.named">{{ char.text }}</span>
                          @if (!last) {<span class="visually-hidden">{{ ' ' }}</span>}
                        }
                        @if (range.hidden) {
                          <span class="more">and {{ range.hidden }} more</span>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            }
          } @else if (row.href) {
            <a [href]="row.href" target="_blank" rel="noopener noreferrer">{{ row.value }}</a>
          } @else {
            {{ row.value }}
          }
        </dd>
      }
    </dl>
    @for (note of notes(); track note) {
      <p class="note"><tui-icon icon="@tui.info" aria-hidden="true" /> {{ note }}</p>
    }
    @for (warning of warnings(); track warning) {
      <p class="note note_warning"><tui-icon icon="@tui.circle-alert" aria-hidden="true" /> {{ warning }}</p>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 0.5rem;
      padding: 0.25rem 0 0.5rem 1.125rem;
      max-width: 60rem;
    }
    .multiline {
      white-space: pre-line;
    }
    .tags {
      white-space: normal;
    }
    .chars {
      margin-block-start: 0.5rem;
      border-collapse: collapse;
      font-size: 0.8125rem;
      white-space: normal;
    }
    .chars th,
    .chars td {
      padding: 0.3125rem 0.75rem 0.3125rem 0;
      text-align: start;
      vertical-align: top;
      border-block-start: 1px solid var(--app-border);
    }
    .chars thead th {
      border-block-start: 0;
      color: var(--tui-text-secondary);
      font-weight: 700;
    }
    .chars tbody th {
      color: var(--tui-text-secondary);
      font-weight: 600;
      white-space: nowrap;
    }
    .code-points {
      font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
      white-space: nowrap;
    }
    /* Characters read as code: monospace, own color, so "-", "." or "/" stand out. */
    .glyphs {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 0.75rem;
    }
    .glyph {
      color: var(--app-info-fg);
      font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
      font-size: 1rem;
      font-weight: 700;
    }
    .glyph_named {
      font-family: var(--tui-typography-family-text);
      font-size: 0.8125rem;
      font-style: italic;
      font-weight: 600;
    }
    .more {
      color: var(--tui-text-secondary);
      font-style: italic;
    }
    .alert,
    .note {
      display: flex;
      gap: 0.5rem;
      align-items: flex-start;
      margin: 0;
      font-size: 0.875rem;
    }
    .alert {
      padding: 0.5rem 0.75rem;
      border-radius: 0.5rem;
      background: var(--app-warning-bg);
      color: var(--app-warning-fg);
      font-weight: 700;
    }
    .alert[data-tone='danger'] {
      background: var(--app-danger-bg);
      color: var(--app-danger-fg);
    }
    .note {
      color: var(--tui-text-secondary);
    }
    .note_warning {
      color: var(--app-warning-fg);
    }
    tui-icon {
      flex: none;
      font-size: 1rem;
      margin-block-start: 0.125rem;
    }
  `,
})
export class FontDetails {
  readonly group = input.required<FontGroup>();

  protected readonly rows = computed<Row[]>(() => {
    const group = this.group();
    const font = group.objects[0];
    const names = font.program?.names ?? {};
    const rows: Row[] = [];
    const add = (row: Row | false) => {
      if (row && row.value) rows.push(row);
    };
    add(!!names.copyright && { label: 'Copyright', value: names.copyright, help: GLOSSARY.copyright });
    add(!!names.notice && names.notice !== names.copyright && { label: 'Notice', value: names.notice });
    add(!!names.trademark && { label: 'Trademark', value: names.trademark });
    add(!!names.manufacturer && { label: 'Manufacturer', value: names.manufacturer });
    add(!!names.license && { label: 'License', value: names.license!, help: GLOSSARY.license });
    add(!!names.licenseUrl && { label: 'License URL', value: names.licenseUrl, href: safeUrl(names.licenseUrl) });
    add({ label: 'Permissions (fsType)', value: fsTypeLabel(font), help: GLOSSARY.permissions });
    add({
      label: 'Glyphs',
      value: group.objects.length > 1 ? group.objects.map((o) => glyphLabel(o)).join(' · ') : glyphLabel(font),
      help: GLOSSARY.glyphs,
    });
    const characters = [...new Set(group.objects.flatMap((o) => o.characters?.codePoints ?? []))].sort((a, b) => a - b);
    const hasMap = group.objects.some((o) => o.characters);
    add({
      label: 'Characters',
      value: !hasMap
        ? 'Unknown: no ToUnicode map'
        : characters.length === 0
          ? 'None listed in the ToUnicode map'
          : `${characters.length} ${characters.length === 1 ? 'character' : 'characters'}${group.objects.some((o) => o.characters?.truncated) ? ' (map cut at its first 70,000 entries)' : ''}`,
      help: CHARACTERS_HELP,
      characterRows: withBlockSpans(characterRows(characters)),
    });
    add(!!font.program && { label: 'Program', value: `${programLabel(font.program!)} · ${sizeLabel(font.program)}`, help: GLOSSARY.program });
    add({ label: 'PDF type', value: pdfTypeLabel(group), help: GLOSSARY.pdfType });
    add({ label: 'Encoding', value: font.encoding, help: GLOSSARY.encoding });
    add({ label: 'ToUnicode', value: font.toUnicode ? 'Yes' : 'No', help: GLOSSARY.toUnicode });
    add({ label: 'Pages', value: group.pages.length ? formatPageRanges(group.pages) : 'Not attached to any page' });
    const tables = font.program?.tables;
    const tagged = (list: string[]) => list.map((tag) => ({ tag: tag.trim(), help: sfntTableHelp(tag) }));
    add(!!tables && { label: 'Tables', value: tables!.join(', '), help: GLOSSARY.tables, mono: true, tags: tagged(tables!) });
    add(
      !!font.program?.missingTables.length && {
        label: 'Missing tables',
        value: font.program!.missingTables.join(', '),
        mono: true,
        tags: tagged(font.program!.missingTables),
      },
    );
    add({
      label: 'PDF objects',
      value: group.objects.map((o) => `${o.id} (${o.pages.length ? `p. ${formatPageRanges(o.pages)}` : 'no page'})`).join(', '),
      help: GLOSSARY.objects,
      mono: true,
    });
    return rows;
  });

  protected readonly notes = computed(() => [...new Set(this.group().objects.flatMap((o) => o.notes))]);
  protected readonly warnings = computed(() => [...new Set(this.group().objects.flatMap((o) => o.warnings))]);
}
