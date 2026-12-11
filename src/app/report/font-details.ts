import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TuiIcon } from '@taiga-ui/core';
import { FontGroup } from '../analysis/model';
import { declaredLicense, formatPageRanges, pdfTypeLabel, fsTypeLabel, glyphLabel, programLabel, safeUrl, sizeLabel } from './format';
import { CHARACTERS_HELP, GLOSSARY, sfntTableHelp } from './glossary';
import { CharacterItem, characterItems, formatCodePointRanges, groupByBlock } from '../analysis/unicode';
import { Term } from './term';

interface Row {
  readonly label: string;
  readonly value: string;
  readonly help?: string;
  readonly href?: string | null;
  readonly mono?: boolean;
  /** Table tags, each with its own tooltip. */
  readonly tags?: readonly { tag: string; help: string }[];
  /** Characters grouped by Unicode block. */
  readonly blocks?: readonly { name: string; count: number; characters: CharacterItem[]; ranges: string }[];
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
          } @else if (row.blocks) {
            {{ row.value }}
            <span class="blocks">
              @for (block of row.blocks; track block.name) {
                <span class="block">
                  <span class="block-name">{{ block.name }} ({{ block.count }})</span>
                  <span class="block-chars">
                    @for (item of block.characters; track $index; let last = $last) {
                      <span class="item"
                        ><code class="glyph" [class.glyph_named]="item.named">{{ item.from }}</code
                        >@if (item.to) {<span class="to">&#32;to&#32;</span><code class="glyph">{{ item.to }}</code>}@if (!last) {<span class="visually-hidden">,&#32;</span>}</span
                      >
                    }
                  </span>
                  <span class="block-ranges">{{ block.ranges }}</span>
                </span>
              }
            </span>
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
    .blocks {
      display: grid;
      gap: 0.5rem;
      margin-block-start: 0.375rem;
      white-space: normal;
    }
    .block {
      display: grid;
      gap: 0.125rem;
    }
    .block-name {
      color: var(--tui-text-secondary);
      font-size: 0.8125rem;
      font-weight: 700;
    }
    .block-chars {
      display: flex;
      flex-wrap: wrap;
      gap: 0.3125rem 0.5rem;
      line-height: 1.6;
    }
    .item {
      display: inline-flex;
      align-items: baseline;
      gap: 0.25rem;
      white-space: nowrap;
    }
    /* Characters read as code: monospace, own color and background, so "-", "." or "/" stand out. */
    .glyph {
      display: inline-block;
      min-width: 1.1em;
      padding: 0 0.3em;
      border-radius: 0.25rem;
      background: var(--app-info-bg);
      color: var(--app-info-fg);
      font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
      font-size: 0.9375rem;
      font-weight: 600;
      text-align: center;
    }
    .glyph_named {
      font-family: var(--tui-typography-family-text);
      font-size: 0.8125rem;
      font-style: italic;
      font-weight: 600;
    }
    .to {
      color: var(--tui-text-secondary);
      font-size: 0.8125rem;
    }
    .block-ranges {
      color: var(--tui-text-secondary);
      font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
      font-size: 0.75rem;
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
    const license = declaredLicense(font);
    add({
      label: 'License',
      value: names.license ?? (license ? '' : 'Not stated in the file.'),
      help: GLOSSARY.license,
    });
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
      blocks: groupByBlock(characters).map((block) => ({
        name: block.name,
        count: block.codePoints.length,
        characters: characterItems(block.codePoints),
        ranges: formatCodePointRanges(block.codePoints),
      })),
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
