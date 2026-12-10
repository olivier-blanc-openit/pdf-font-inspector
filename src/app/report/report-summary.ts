import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TuiIcon } from '@taiga-ui/core';
import { CATEGORY_ORDER, FontReport } from '../analysis/model';
import { CATEGORY_PLURAL_LABELS, formatBytes, formatPdfDate } from './format';

/** Verdict, counters and document metadata. */
@Component({
  selector: 'app-report-summary',
  imports: [TuiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let summary = report().summary;
    <section class="verdict" [attr.data-tone]="summary.verdict.tone" aria-labelledby="verdict-title">
      <tui-icon [icon]="verdictIcon()" class="verdict-icon" aria-hidden="true" />
      <div>
        <h2 id="verdict-title">{{ summary.verdict.headline }}</h2>
        <p>{{ summary.verdict.detail }}</p>
        @if (summary.alertCounts.danger + summary.alertCounts.warning > 0) {
          <p class="alerts-line">
            {{ alertLine() }} — see the flagged fonts below.
          </p>
        }
      </div>
    </section>

    <ul class="counters" aria-label="Fonts by storage">
      @for (category of categories; track category) {
        <li class="counter" [attr.data-tone]="category">
          <span class="value">{{ summary.counts[category] }}</span>
          <span class="label">{{ labels[category] }}</span>
        </li>
      }
      <li class="counter" [attr.data-tone]="summary.alertCounts.danger ? 'danger' : summary.alertCounts.warning ? 'warning' : 'none'">
        <span class="value">{{ summary.alertCounts.danger + summary.alertCounts.warning }}</span>
        <span class="label">Alerts</span>
      </li>
    </ul>
    <p class="objects">
      {{ summary.fontCount }} distinct {{ summary.fontCount === 1 ? 'font' : 'fonts' }} in
      {{ summary.objectCount }} font {{ summary.objectCount === 1 ? 'object' : 'objects' }}.
    </p>

    <section class="metadata" aria-labelledby="metadata-title">
      <h2 id="metadata-title" class="section-title">Document</h2>
      <dl>
        @for (row of metadata(); track row.label) {
          <div class="row">
            <dt>{{ row.label }}</dt>
            <dd [class.mono]="row.mono">{{ row.value }}</dd>
          </div>
        }
      </dl>
    </section>
  `,
  styles: `
    :host {
      display: grid;
      gap: 1rem;
    }
    .verdict {
      display: flex;
      gap: 0.75rem;
      align-items: flex-start;
      padding: 1rem 1.25rem;
      border-radius: 0.75rem;
      border-inline-start: 0.375rem solid var(--app-neutral-fg);
      background: var(--app-neutral-bg);
      color: var(--app-neutral-fg);
    }
    .verdict[data-tone='ok'] {
      background: var(--app-ok-bg);
      color: var(--app-ok-fg);
      border-color: currentColor;
    }
    .verdict[data-tone='warning'] {
      background: var(--app-warning-bg);
      color: var(--app-warning-fg);
      border-color: currentColor;
    }
    .verdict[data-tone='danger'] {
      background: var(--app-danger-bg);
      color: var(--app-danger-fg);
      border-color: currentColor;
    }
    .verdict h2 {
      color: inherit;
      font-size: 1.25rem;
    }
    .verdict p {
      margin: 0.25rem 0 0;
    }
    .verdict-icon {
      flex: none;
      font-size: 1.5rem;
    }
    .alerts-line {
      font-weight: 700;
    }
    .counters {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(7.5rem, 1fr));
      gap: 0.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .counter {
      display: flex;
      flex-direction: column;
      padding: 0.625rem 0.875rem;
      border: 1px solid var(--app-border);
      border-radius: 0.75rem;
      background: var(--app-surface);
      border-block-start: 0.25rem solid var(--app-border);
    }
    .counter[data-tone='subset'] { border-block-start-color: var(--app-ok-fg); }
    .counter[data-tone='full'] { border-block-start-color: var(--app-info-fg); }
    .counter[data-tone='type3'] { border-block-start-color: var(--app-type3-fg); }
    .counter[data-tone='not-embedded'],
    .counter[data-tone='warning'] { border-block-start-color: var(--app-warning-fg); }
    .counter[data-tone='danger'] { border-block-start-color: var(--app-danger-fg); }
    .value {
      font: 600 1.5rem / 1.2 var(--tui-typography-family-display);
      font-variant-numeric: tabular-nums;
    }
    .label {
      color: var(--tui-text-secondary);
      font-size: 0.875rem;
    }
    .objects {
      margin: 0;
      color: var(--tui-text-secondary);
      font-size: 0.875rem;
    }
    .section-title {
      font-size: 1rem;
      margin-block-end: 0.5rem;
    }
    dl {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
      gap: 0 1.5rem;
      margin: 0;
    }
    .row {
      display: grid;
      grid-template-columns: 7.5rem 1fr;
      gap: 0.5rem;
      padding: 0.375rem 0;
      border-block-end: 1px solid var(--app-border);
      min-width: 0;
    }
    dt {
      color: var(--tui-text-secondary);
      font-size: 0.875rem;
    }
    dd {
      margin: 0;
      overflow-wrap: anywhere;
    }
  `,
})
export class ReportSummary {
  readonly report = input.required<FontReport>();
  protected readonly categories = CATEGORY_ORDER;
  protected readonly labels = CATEGORY_PLURAL_LABELS;

  protected readonly verdictIcon = computed(() => {
    const tone = this.report().summary.verdict.tone;
    return tone === 'ok' ? '@tui.circle-check' : tone === 'neutral' ? '@tui.info' : '@tui.triangle-alert';
  });

  protected readonly alertLine = computed(() => {
    const { danger, warning } = this.report().summary.alertCounts;
    const parts: string[] = [];
    if (danger) parts.push(`${danger} critical ${danger === 1 ? 'alert' : 'alerts'}`);
    if (warning) parts.push(`${warning} ${warning === 1 ? 'warning' : 'warnings'}`);
    return parts.join(' and ');
  });

  protected readonly metadata = computed(() => {
    const doc = this.report().document;
    const rows: { label: string; value: string; mono?: boolean }[] = [];
    const add = (label: string, value: string | undefined | null, mono = false) => {
      if (value) rows.push({ label, value, mono });
    };
    add('File', doc.fileName);
    add('Size', formatBytes(doc.fileSize));
    add('Pages', String(doc.pageCount));
    add('PDF version', doc.pdfVersion);
    add('Title', doc.title);
    add('Author', doc.author);
    add('Subject', doc.subject);
    add('Keywords', doc.keywords);
    add('Creator', doc.creator);
    add('Producer', doc.producer);
    add('Created', formatPdfDate(doc.creationDate));
    add('Modified', formatPdfDate(doc.modDate));
    return rows;
  });
}
