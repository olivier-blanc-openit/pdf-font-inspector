import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TuiIcon } from '@taiga-ui/core';
import { EmbeddingCategory, FontReport } from '../analysis/model';
import { CATEGORY_HELP, GLOSSARY } from './glossary';
import { Term } from './term';

const ORDER: readonly EmbeddingCategory[] = ['subset', 'type3', 'full', 'not-embedded'];
const LINE_ORDER: readonly EmbeddingCategory[] = ['not-embedded', 'full', 'subset', 'type3'];
const LINE_WORDS: Record<EmbeddingCategory, [string, string]> = {
  subset: ['subset font file', 'subset font files'],
  full: ['complete font file', 'complete font files'],
  type3: ['Type 3 font', 'Type 3 fonts'],
  'not-embedded': ['font', 'fonts'],
};
const LINE_TEXT: Record<EmbeddingCategory, (count: number) => string> = {
  subset: () => ', holding only the glyphs used here',
  full: () => ', extractable in full',
  type3: () => ': no font file, only drawings of the glyphs',
  'not-embedded': () => ' not in the file',
};
const WORDS: Record<EmbeddingCategory, [string, string]> = {
  subset: ['subset', 'subsets'],
  type3: ['Type 3', 'Type 3'],
  full: ['fully embedded', 'fully embedded'],
  'not-embedded': ['not embedded', 'not embedded'],
};

/** Counts on the left, verdict on the right: what a reader needs before scrolling. */
@Component({
  selector: 'app-report-summary',
  imports: [TuiIcon, Term],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let summary = report().summary;
    <div class="counts">
      <h1 id="summary-title" class="total" tabindex="-1">{{ summary.fontCount }} {{ summary.fontCount === 1 ? 'font' : 'fonts' }}</h1>
      @if (summary.fontCount) {
        <p class="breakdown">
          @for (part of parts(); track part.category; let last = $last) {
            <span [class.zero]="!part.count"
              ><strong>{{ part.count }}</strong>&nbsp;<app-term [help]="part.help">{{ part.label }}</app-term></span
            >@if (!last) {<span class="sep">, </span>}
          }
        </p>
        @if (summary.objectCount !== summary.fontCount) {
          <p class="objects">
            Stored in {{ summary.objectCount }} <app-term [help]="glossary.objects">PDF objects</app-term>: some fonts appear more than once.
          </p>
        }
      }
    </div>

    <section class="verdict" [attr.data-tone]="summary.verdict.tone" aria-labelledby="verdict-title">
      <h2 id="verdict-title" class="visually-hidden">Verdict</h2>
      <ul>
        <li class="line" [attr.data-tone]="summary.verdict.tone">
          <tui-icon [icon]="icon()" aria-hidden="true" />
          <span class="statement">{{ summary.verdict.headline }}</span>
          <span class="arrow" aria-hidden="true">→</span>
          <span class="consequence">{{ summary.verdict.detail }}</span>
        </li>
        @for (line of lines(); track line.category) {
          <li class="line" [attr.data-tone]="line.tone">
            <span class="dot" [attr.data-category]="line.category" aria-hidden="true"></span>
            <span class="statement">
              <strong>{{ line.count }}</strong>&nbsp;<app-term [help]="line.help">{{ line.label }}</app-term>{{ line.text }}
            </span>
            <span class="arrow" aria-hidden="true">→</span>
            <span class="consequence status">{{ line.status }}</span>
          </li>
        }
      </ul>
    </section>
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 2rem;
      align-items: start;
    }
    .total {
      margin: 0;
      font-size: 2.25rem;
      line-height: 1.15;

      &:focus {
        outline: none;
      }
      &:focus-visible {
        outline: 2px solid var(--tui-border-focus);
      }
    }
    .breakdown {
      margin: 0.375rem 0 0;
      font-size: 1.1875rem;
      line-height: 1.5;
    }
    .breakdown strong {
      font-weight: 800;
    }
    .breakdown app-term {
      font-weight: 700;
    }
    .zero {
      color: var(--tui-text-tertiary);
    }
    .zero app-term {
      font-weight: 600;
    }
    .objects {
      margin: 0.25rem 0 0;
      color: var(--tui-text-secondary);
      font-size: 0.875rem;
    }
    /* The whole box takes the verdict's color: green when everything is fine. */
    .verdict {
      --line: var(--app-border);
      padding: 0.75rem 1rem;
      border: 1px solid var(--app-border);
      border-radius: 0.75rem;
      background: var(--app-surface);
    }
    .verdict[data-tone='ok'] {
      --line: color-mix(in srgb, var(--app-ok-fg) 22%, transparent);
      border-color: var(--line);
      background: var(--app-ok-bg);
    }
    .verdict[data-tone='warning'] {
      --line: color-mix(in srgb, var(--app-warning-fg) 25%, transparent);
      border-color: var(--line);
      background: var(--app-warning-bg);
    }
    .verdict[data-tone='danger'] {
      --line: color-mix(in srgb, var(--app-danger-fg) 25%, transparent);
      border-color: var(--line);
      background: var(--app-danger-bg);
    }
    ul {
      display: grid;
      gap: 0.25rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .line {
      display: grid;
      grid-template-columns: 1.25rem minmax(0, 1fr) auto minmax(0, max-content);
      align-items: baseline;
      gap: 0.5rem;
      padding: 0.375rem 0;
      font-size: 0.9375rem;
      line-height: 1.45;
    }
    .line + .line {
      border-block-start: 1px solid var(--line);
    }
    .line:first-child .statement {
      font-weight: 800;
    }
    .line[data-tone='ok'] > tui-icon,
    .line[data-tone='ok'] .status {
      color: var(--app-ok-fg);
    }
    .line[data-tone='warning'] > tui-icon,
    .line[data-tone='warning'] .status,
    .line[data-tone='warning']:first-child .statement {
      color: var(--app-warning-fg);
    }
    .line[data-tone='danger'] > tui-icon,
    .line[data-tone='danger'] .status,
    .line[data-tone='danger']:first-child .statement {
      color: var(--app-danger-fg);
    }
    tui-icon {
      font-size: 1.125rem;
      align-self: center;
    }
    .dot {
      justify-self: center;
      align-self: center;
      width: 0.5rem;
      height: 0.5rem;
      border-radius: 50%;
      background: var(--app-neutral-fg);
    }
    .dot[data-category='subset'] { background: var(--app-ok-fg); }
    .dot[data-category='full'] { background: var(--app-info-fg); }
    .dot[data-category='type3'] { background: var(--app-type3-fg); }
    .dot[data-category='not-embedded'] { background: var(--app-warning-fg); }
    .arrow,
    .consequence {
      color: var(--tui-text-secondary);
    }
    .status {
      font-weight: 700;
      white-space: nowrap;
    }
  `,
})
export class ReportSummary {
  readonly report = input.required<FontReport>();
  protected readonly glossary = GLOSSARY;

  protected readonly parts = computed(() => {
    const counts = this.report().summary.counts;
    return ORDER.map((category) => ({
      category,
      count: counts[category],
      label: WORDS[category][counts[category] === 1 ? 0 : 1],
      help: CATEGORY_HELP[category],
    }));
  });

  protected readonly icon = computed(() => {
    const tone = this.report().summary.verdict.tone;
    return tone === 'ok' ? '@tui.circle-check' : tone === 'neutral' ? '@tui.info' : '@tui.triangle-alert';
  });

  /** One line per storage category present: what it means, and its alerts. */
  protected readonly lines = computed(() => {
    const { summary, groups } = this.report();
    return LINE_ORDER.filter((category) => summary.counts[category] > 0).map((category) => {
      const count = summary.counts[category];
      const alerts = groups.filter((g) => g.category === category).flatMap((g) => g.alerts);
      const danger = alerts.filter((a) => a.severity === 'danger').length;
      const warning = alerts.length - danger;
      const status = danger
        ? `${danger} critical ${danger === 1 ? 'alert' : 'alerts'}${warning ? `, ${warning} ${warning === 1 ? 'warning' : 'warnings'}` : ''}`
        : warning
          ? `${warning} ${warning === 1 ? 'warning' : 'warnings'}`
          : 'No alert';
      return {
        category,
        count,
        label: LINE_WORDS[category][count === 1 ? 0 : 1],
        text: LINE_TEXT[category](count),
        help: CATEGORY_HELP[category],
        status,
        tone: danger ? 'danger' : warning ? 'warning' : 'ok',
      };
    });
  });
}
