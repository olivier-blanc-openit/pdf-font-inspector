import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TuiIcon } from '@taiga-ui/core';
import { FontGroup } from '../analysis/model';
import { declaredLicense, formatPageRanges, pdfTypeLabel, fsTypeLabel, glyphLabel, programLabel, safeUrl, sizeLabel } from './format';
import { GLOSSARY } from './glossary';
import { Term } from './term';

interface Row {
  readonly label: string;
  readonly value: string;
  readonly help?: string;
  readonly href?: string | null;
  readonly mono?: boolean;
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
          @if (row.href) {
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
    add(!!font.program && { label: 'Program', value: `${programLabel(font.program!)} · ${sizeLabel(font.program)}`, help: GLOSSARY.program });
    add({ label: 'PDF type', value: pdfTypeLabel(group), help: GLOSSARY.pdfType });
    add({ label: 'Encoding', value: font.encoding, help: GLOSSARY.encoding });
    add({ label: 'ToUnicode', value: font.toUnicode ? 'Yes' : 'No', help: GLOSSARY.toUnicode });
    add({ label: 'Pages', value: group.pages.length ? formatPageRanges(group.pages) : 'Not attached to any page' });
    const tables = font.program?.tables;
    add(!!tables && { label: 'Tables', value: tables!.map((t) => t.trim()).join(', '), help: GLOSSARY.tables, mono: true });
    add(!!font.program?.missingTables.length && { label: 'Missing tables', value: font.program!.missingTables.join(', '), mono: true });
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
