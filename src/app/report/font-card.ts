import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TuiIcon } from '@taiga-ui/core';
import { FontGroup } from '../analysis/model';
import { NameKey } from '../analysis/sfnt';
import {
  CATEGORY_LABELS,
  formatPageRanges,
  fsTypeLabel,
  glyphLabel,
  pdfTypeLabel,
  sizeLabel,
  storageLabel,
} from './format';

const NAME_LABELS: Partial<Record<NameKey | 'notice', string>> = {
  copyright: 'Copyright',
  notice: 'Notice',
  trademark: 'Trademark',
  manufacturer: 'Manufacturer',
  license: 'License',
  licenseUrl: 'License URL',
};

/** One font: a group of PDF font objects sharing a name, type and storage. */
@Component({
  selector: 'app-font-card',
  imports: [TuiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let g = group();
    @let font = first();
    <article class="card" [attr.aria-labelledby]="headingId()">
      <header class="head">
        <h3 [id]="headingId()" class="name">
          @if (g.subsetPrefix) {
            <span class="prefix" title="Subset prefix">{{ g.subsetPrefix }}+</span>
          }
          <span>{{ g.baseName }}</span>
        </h3>
        <div class="tags">
          <span class="pill" [attr.data-tone]="g.category">{{ categoryLabel() }}</span>
          @if (g.category !== 'type3') {
            <span class="pill">{{ pdfType() }}</span>
          }
          @if (g.objects.length > 1) {
            <span class="pill">{{ g.objects.length }} objects</span>
          }
        </div>
      </header>

      @if (g.alerts.length) {
        <ul class="alerts">
          @for (alert of g.alerts; track alert.code) {
            <li class="alert" [attr.data-tone]="alert.severity">
              <tui-icon icon="@tui.triangle-alert" aria-hidden="true" />
              <span><span class="visually-hidden">{{ alert.severity === 'danger' ? 'Critical:' : 'Warning:' }} </span>{{ alert.message }}</span>
            </li>
          }
        </ul>
      }

      <dl class="facts">
        <div class="fact"><dt>Storage</dt><dd>{{ storage() }}</dd></div>
        <div class="fact"><dt>Embedding permissions (fsType)</dt><dd>{{ fsType() }}</dd></div>
        <div class="fact"><dt>Glyphs</dt><dd>{{ glyphs() }}</dd></div>
        @if (font.program) {
          <div class="fact"><dt>Program size</dt><dd>{{ size() }}</dd></div>
        }
        <div class="fact"><dt>Encoding</dt><dd>{{ font.encoding }}</dd></div>
        <div class="fact"><dt>ToUnicode map</dt><dd>{{ font.toUnicode ? 'Yes' : 'No' }}</dd></div>
        <div class="fact"><dt>Pages</dt><dd>{{ pages() }}</dd></div>
        @for (entry of names(); track entry.label) {
          <div class="fact fact_wide">
            <dt>{{ entry.label }}</dt>
            <dd class="multiline">{{ entry.value }}</dd>
          </div>
        }
      </dl>

      @if (notes().length) {
        <ul class="notes">
          @for (note of notes(); track note) {
            <li>
              <tui-icon icon="@tui.info" aria-hidden="true" />
              <span>{{ note }}</span>
            </li>
          }
        </ul>
      }

      <details class="details">
        <summary>Technical details</summary>
        <dl class="facts">
          @if (font.program?.tables; as tables) {
            <div class="fact fact_wide"><dt>Tables</dt><dd class="mono">{{ joinTags(tables) }}</dd></div>
            @if (font.program!.missingTables.length) {
              <div class="fact fact_wide">
                <dt>Missing tables</dt>
                <dd class="mono">{{ joinTags(font.program!.missingTables) }}</dd>
              </div>
            }
          }
          @if (font.program?.names?.postscriptName; as psName) {
            <div class="fact"><dt>PostScript name (program)</dt><dd class="mono">{{ psName }}</dd></div>
          }
          @if (font.program?.cidKeyed) {
            <div class="fact"><dt>CID-keyed</dt><dd>Yes</dd></div>
          }
          <div class="fact"><dt>Name read from</dt><dd class="mono">{{ nameSource() }}</dd></div>
        </dl>
        <div class="table-wrap">
          <table>
            <caption class="visually-hidden">PDF objects of this font</caption>
            <thead>
              <tr>
                <th scope="col">Object</th>
                <th scope="col">Glyphs</th>
                <th scope="col">Encoding</th>
                <th scope="col">ToUnicode</th>
                <th scope="col">Pages</th>
              </tr>
            </thead>
            <tbody>
              @for (object of g.objects; track object.id) {
                <tr>
                  <td class="mono">{{ object.id }}</td>
                  <td>{{ object.glyphCount ?? '—' }}</td>
                  <td>{{ object.encoding }}</td>
                  <td>{{ object.toUnicode ? 'Yes' : 'No' }}</td>
                  <td>{{ formatPages(object.pages) }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        @for (warning of warnings(); track warning) {
          <p class="warning"><tui-icon icon="@tui.circle-alert" aria-hidden="true" /> {{ warning }}</p>
        }
      </details>
    </article>
  `,
  styleUrl: './font-card.scss',
})
export class FontCard {
  readonly group = input.required<FontGroup>();

  protected readonly first = computed(() => this.group().objects[0]);
  protected readonly headingId = computed(() => `font-${this.group().objects[0].id.replace(/\W+/g, '-')}`);
  protected readonly categoryLabel = computed(() => CATEGORY_LABELS[this.group().category]);
  protected readonly pdfType = computed(() => pdfTypeLabel(this.group()));
  protected readonly storage = computed(() => storageLabel(this.first()));
  protected readonly fsType = computed(() => fsTypeLabel(this.first()));
  protected readonly size = computed(() => sizeLabel(this.first().program));
  protected readonly pages = computed(() => {
    const pages = this.group().pages;
    return pages.length ? formatPageRanges(pages) : 'Not attached to any page';
  });
  protected readonly glyphs = computed(() => {
    const objects = this.group().objects;
    if (objects.length === 1) return glyphLabel(objects[0]);
    return objects.map((o) => glyphLabel(o)).join(' · ');
  });
  protected readonly names = computed(() => {
    const names = this.first().program?.names ?? {};
    return (Object.keys(NAME_LABELS) as (keyof typeof NAME_LABELS)[])
      .filter((key) => names[key])
      .map((key) => ({ label: NAME_LABELS[key]!, value: names[key]! }));
  });
  protected readonly notes = computed(() => [...new Set(this.group().objects.flatMap((o) => o.notes))]);
  protected readonly warnings = computed(() => [...new Set(this.group().objects.flatMap((o) => o.warnings))]);
  protected readonly nameSource = computed(() => {
    const source = this.first().nameSource;
    return source === 'BaseFont' ? '/BaseFont' : source === 'FontName' ? 'FontDescriptor /FontName' : '(none)';
  });

  protected joinTags(tags: string[]): string {
    return tags.map((tag) => tag.trim()).join(', ');
  }

  protected formatPages(pages: number[]): string {
    return pages.length ? formatPageRanges(pages) : '—';
  }
}
