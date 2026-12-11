import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { FontGroup } from '../analysis/model';
import { FontDetails } from './font-details';
import { ALERT_LABELS, CATEGORY_HELP, GLOSSARY, USAGE_HELP } from './glossary';
import { CATEGORY_LABELS, declaredLicense, formatPageRanges, fsTypeLabel, licenseClues, pdfTypeShort, permissionsShort } from './format';
import { Term } from './term';

interface Row {
  readonly group: FontGroup;
  readonly id: string;
  readonly categoryLabel: string;
  readonly categoryHelp: string;
  readonly pdfType: string;
  readonly permissions: string;
  readonly permissionsHelp: string;
  readonly license: string | null;
  readonly licenseHelp: string;
  readonly pages: string;
}

/** One row per font; a row unfolds into the font's details. */
@Component({
  selector: 'app-font-table',
  imports: [Term, FontDetails],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './font-table.html',
  styleUrl: './font-table.scss',
})
export class FontTable {
  readonly groups = input.required<FontGroup[]>();
  protected readonly glossary = GLOSSARY;
  protected readonly alertLabels = ALERT_LABELS;
  private readonly expanded = signal<ReadonlySet<string>>(new Set());

  protected readonly rows = computed<Row[]>(() =>
    this.groups().map((group, index) => {
      const font = group.objects[0];
      const fsType = font.program?.fsType;
      const license = declaredLicense(font);
      return {
        group,
        id: `font-${index}`,
        categoryLabel: CATEGORY_LABELS[group.category],
        categoryHelp: CATEGORY_HELP[group.category],
        pdfType: pdfTypeShort(group),
        permissions: permissionsShort(font),
        permissionsHelp: fsType ? `${USAGE_HELP[fsType.usage]} ${fsTypeLabel(font)}.` : fsTypeLabel(font),
        license,
        licenseHelp: license ? `Declared in the font program: ${license}` : licenseClues(font),
        pages: group.pages.length ? formatPageRanges(group.pages) : '—',
      };
    }),
  );

  protected readonly hasPrefix = computed(() => this.groups().some((g) => g.subsetPrefix));
  /** PDFs rarely carry a license (only the font's name table can): no column when no font declares one. */
  protected readonly showLicense = computed(() => this.rows().some((row) => row.license));

  protected isExpanded(key: string): boolean {
    return this.expanded().has(key);
  }

  protected toggle(key: string): void {
    const next = new Set(this.expanded());
    if (next.has(key)) next.delete(key);
    else next.add(key);
    this.expanded.set(next);
  }
}
