import {
  Alert,
  AlertSeverity,
  CATEGORY_ORDER,
  EmbeddingCategory,
  FontGroup,
  FontObject,
  ReportSummary,
  Verdict,
} from './model';

export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

/** Groups font objects by full name, PDF type and embedding category. */
export function groupFonts(fonts: readonly FontObject[]): FontGroup[] {
  const groups = new Map<string, FontObject[]>();
  for (const font of fonts) {
    const key = [font.name, font.subtype, font.descendantSubtype ?? '', font.category].join('|');
    const list = groups.get(key);
    if (list) list.push(font);
    else groups.set(key, [font]);
  }
  return [...groups.entries()]
    .map(([key, objects]): FontGroup => {
      const first = objects[0];
      const alerts = new Map<string, Alert>();
      for (const alert of objects.flatMap((o) => o.alerts)) if (!alerts.has(alert.code)) alerts.set(alert.code, alert);
      return {
        key,
        name: first.name,
        baseName: first.baseName,
        subsetPrefix: first.subsetPrefix,
        subtype: first.subtype,
        descendantSubtype: first.descendantSubtype,
        category: first.category,
        objects,
        pages: [...new Set(objects.flatMap((o) => o.pages))].sort((a, b) => a - b),
        alerts: [...alerts.values()],
      };
    })
    .sort((a, b) => a.baseName.localeCompare(b.baseName) || a.name.localeCompare(b.name) || a.subtype.localeCompare(b.subtype));
}

const CATEGORY_WORDS: Record<EmbeddingCategory, [string, string]> = {
  subset: ['subset', 'subsets'],
  full: ['fully embedded', 'fully embedded'],
  type3: ['Type 3', 'Type 3'],
  'not-embedded': ['not embedded', 'not embedded'],
};

export function summarize(groups: readonly FontGroup[], objectCount: number): ReportSummary {
  const counts: Record<EmbeddingCategory, number> = { subset: 0, full: 0, type3: 0, 'not-embedded': 0 };
  const alertCounts: Record<AlertSeverity, number> = { danger: 0, warning: 0 };
  for (const group of groups) {
    counts[group.category] += 1;
    for (const alert of group.alerts) alertCounts[alert.severity] += 1;
  }
  const fontCount = groups.length;
  return { counts, fontCount, objectCount, alertCounts, verdict: verdictFor(counts, fontCount, groups) };
}

function verdictFor(counts: Record<EmbeddingCategory, number>, fontCount: number, groups: readonly FontGroup[]): Verdict {
  if (fontCount === 0) {
    return {
      tone: 'neutral',
      headline: 'No fonts found',
      detail: 'This PDF contains no font objects. Text may have been converted to outlines, or the document contains only images.',
    };
  }
  const parts = CATEGORY_ORDER.filter((c) => counts[c] > 0).map((c) => {
    const [one, many] = CATEGORY_WORDS[c];
    return `${counts[c]} ${counts[c] === 1 ? one : many}`;
  });
  const detail = `${plural(fontCount, 'font')}: ${parts.join(', ')}.`;
  const restricted = groups.filter((g) => g.alerts.some((a) => a.code === 'restricted-embedded')).length;
  if (restricted > 0) {
    return {
      tone: 'danger',
      headline: `${plural(restricted, 'font')} with a restricted license ${restricted === 1 ? 'is' : 'are'} embedded`,
      detail,
    };
  }
  if (counts['not-embedded'] > 0) {
    const n = counts['not-embedded'];
    return { tone: 'warning', headline: `${plural(n, 'font')} ${n === 1 ? 'is' : 'are'} not embedded`, detail };
  }
  if (counts.full > 0) {
    return {
      tone: 'ok',
      headline: `All fonts are embedded, ${counts.full === fontCount ? 'all' : counts.full} in full`,
      detail,
    };
  }
  if (counts.type3 === fontCount) return { tone: 'ok', headline: 'All fonts are Type 3 outlines', detail };
  if (counts.subset === fontCount) return { tone: 'ok', headline: 'All fonts are embedded as subsets', detail };
  return { tone: 'ok', headline: 'All fonts are embedded as subsets or Type 3 outlines', detail };
}

/** Formats 1-based page numbers as compact ranges: [1,2,3,5] → "1–3, 5". */
export function formatPageRanges(pages: readonly number[]): string {
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const ranges: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const start = sorted[i];
    while (i + 1 < sorted.length && sorted[i + 1] === sorted[i] + 1) i++;
    ranges.push(start === sorted[i] ? `${start}` : `${start}–${sorted[i]}`);
  }
  return ranges.join(', ');
}
