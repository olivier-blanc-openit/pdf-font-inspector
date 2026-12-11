import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTaiga } from '@taiga-ui/core';
import { fakeFont, fakeReport } from '../testing/fake-report';
import { ANALYSIS_WORKER_FACTORY, AnalysisWorker } from './analysis.service';
import { App } from './app';
import type { WorkerRequest } from './workers/analysis-messages';

/** Visible text: without the tooltip explanations kept for screen readers. */
function visibleText(element: Element | null): string {
  if (!element) return '';
  const clone = element.cloneNode(true) as Element;
  clone.querySelectorAll('.visually-hidden').forEach((hidden) => hidden.remove());
  return (clone.textContent ?? '').replace(/\s+/g, ' ').replace(/\s+([,:])/g, '$1').trim();
}

describe('App', () => {
  let worker: AnalysisWorker & { requests: WorkerRequest[] };

  beforeEach(async () => {
    worker = {
      onmessage: null,
      onerror: null,
      requests: [],
      postMessage(message: WorkerRequest) {
        this.requests.push(message);
      },
      terminate: () => undefined,
    };
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideTaiga(), { provide: ANALYSIS_WORKER_FACTORY, useValue: () => worker }],
    }).compileComponents();
  });

  async function showReport(report = fakeReport()): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const zone = fixture.nativeElement.querySelector('app-drop-zone .zone') as HTMLElement;
    const drop = new Event('drop', { bubbles: true, cancelable: true }) as DragEvent;
    Object.defineProperty(drop, 'dataTransfer', { value: { files: [new File(['%PDF-1.7'], 'sample.pdf')] } });
    zone.dispatchEvent(drop);
    await new Promise((resolve) => setTimeout(resolve, 10));
    worker.onmessage?.({ data: { id: worker.requests[0].id, ok: true, report } } as MessageEvent);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  async function render(): Promise<{ fixture: ReturnType<typeof TestBed.createComponent<App>>; page: HTMLElement }> {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    return { fixture, page: fixture.nativeElement as HTMLElement };
  }

  it('shows the drop zone and the notices first', async () => {
    const { page } = await render();
    expect(page.querySelector('h1')?.textContent).toContain('Which fonts does this PDF contain?');
    expect(page.querySelector('.notice')?.textContent).toContain('Runs entirely in your browser');
    expect(page.querySelector('.notice')?.textContent).toContain('not legal advice');
    expect(page.querySelector('app-drop-zone button')?.textContent).toContain('Choose a PDF');
    expect(page.textContent).not.toContain('How to read this report');
  });

  it('summarizes the counts in one sentence that adds up', async () => {
    const report = fakeReport([
      fakeFont(),
      fakeFont({ id: '5 0 R', objectNumber: 5, name: 'T3-A', baseName: 'T3-A', subsetPrefix: null, subtype: 'Type3', descendantSubtype: null, category: 'type3', program: null, charProcs: 4 }),
      fakeFont({ id: '6 0 R', objectNumber: 6, name: 'T3-B', baseName: 'T3-B', subsetPrefix: null, subtype: 'Type3', descendantSubtype: null, category: 'type3', program: null, charProcs: 2 }),
    ]);
    const page = await showReport(report);
    expect(page.querySelector('#summary-title')?.textContent?.trim()).toBe('3 fonts');
    expect(visibleText(page.querySelector('.breakdown'))).toBe(
      '1 subset, 2 Type 3, 0 fully embedded, 0 not embedded',
    );
    const lines = [...page.querySelectorAll('.verdict .line')].map((l) => visibleText(l.querySelector('.statement')));
    expect(lines).toEqual([
      'All fonts travel with the file',
      '1 subset font file, holding only the glyphs used here',
      '2 Type 3 fonts: no font file, only drawings of the glyphs',
    ]);
  });

  it('renders one table row per font, with explained values', async () => {
    const page = await showReport();
    const row = page.querySelector('app-font-table tbody tr')!;
    expect(row.querySelector('th')?.textContent).toContain('Example-Regular');
    expect(row.textContent).toContain('Subset');
    expect(row.textContent).toContain('Type 0 · TrueType');
    expect(row.textContent).toContain('Installable');
    // No font declares a license: no License column at all.
    expect(page.querySelector('app-font-table .col-license')).toBeNull();
    expect(row.textContent).not.toContain('Not stated in the file');
    expect(row.textContent).toContain('1–3');
    // Headers and values carry their explanation for screen readers.
    const headerTerm = page.querySelector('app-font-table thead app-term .term')!;
    expect(page.querySelector('#' + headerTerm.getAttribute('aria-describedby'))?.textContent).toContain('One font as the PDF names it');
    const storageTerm = row.querySelector('.storage .term')!;
    expect(page.querySelector('#' + storageTerm.getAttribute('aria-describedby'))?.textContent).toContain('Only the glyphs used');
  });

  it('unfolds a row into the font details', async () => {
    const page = await showReport();
    const toggle = page.querySelector('app-font-table .toggle') as HTMLButtonElement;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    toggle.click();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const details = page.querySelector('app-font-details')!;
    expect(details.textContent).toContain('Copyright Example');
    expect(details.textContent).toContain('0 — Installable');
    expect(details.textContent).toContain('10 glyphs (4 drawn, 6 empty slots)');
    expect(details.textContent).not.toContain('License');
    // Characters from the ToUnicode map: a table, one row per range, by Unicode block.
    expect(visibleText(details)).toContain('7 characters');
    const rows = [...details.querySelectorAll('table.chars tbody tr')].map((tr) =>
      [...tr.children].map((cell) => (cell.textContent ?? '').replace(/\s+/g, ' ').trim()),
    );
    expect(rows).toEqual([
      ['Basic Latin', 'U+0020', 'space'],
      ['U+0041–U+0044', 'A B C D'],
      ['Latin-1 Supplement', 'U+00E9', 'é'],
      ['General Punctuation', 'U+2019', '’'],
    ]);
    expect(details.querySelector('table.chars tbody th')?.getAttribute('rowspan')).toBe('2');
    // Each sfnt table name explains itself.
    const tableTerms = [...details.querySelectorAll('.tags .term')];
    expect(tableTerms.map((t) => t.textContent?.trim())).toEqual(['OS/2', 'cvt', 'glyf', 'name', 'cmap', 'post']);
    expect(page.querySelector('#' + tableTerms[0].getAttribute('aria-describedby'))?.textContent).toContain('embedding permissions');
  });

  it('shows a declared license and links only http(s) URLs', async () => {
    const program = { ...fakeFont().program!, names: { license: 'SIL Open Font License 1.1', licenseUrl: 'https://openfontlicense.org' } };
    const page = await showReport(fakeReport([fakeFont({ program })]));
    expect(page.querySelector('app-font-table .col-license')).not.toBeNull();
    expect(page.querySelector('app-font-table tbody .license')?.textContent).toContain('SIL Open Font License 1.1');
    (page.querySelector('app-font-table .toggle') as HTMLButtonElement).click();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(page.querySelector('app-font-details a')?.getAttribute('href')).toBe('https://openfontlicense.org/');

  });

  it('renders values read from the PDF as text, never as HTML', async () => {
    const hostile = '<img src=x onerror="alert(1)">';
    const report = fakeReport([
      fakeFont({ name: hostile, baseName: hostile, subsetPrefix: null, program: { ...fakeFont().program!, names: { copyright: hostile, licenseUrl: 'javascript:alert(1)' } } }),
    ]);
    const page = await showReport({ ...report, document: { ...report.document, title: hostile, fileName: hostile } });
    (page.querySelector('app-font-table .toggle') as HTMLButtonElement).click();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(page.querySelector('main img')).toBeNull();
    expect(page.querySelector('app-font-details a')).toBeNull();
    expect(page.querySelector('app-font-table tbody th')?.textContent).toContain(hostile);
    expect(page.querySelector('.masthead .file')?.textContent).toContain(hostile);
  });

  it('turns the header button into a drop zone while a file is dragged over a report', async () => {
    const page = await showReport();
    const fileDrag = (type: string) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'dataTransfer', { value: { types: ['Files'], files: [] } });
      return event;
    };
    expect(page.querySelector('.masthead button')?.textContent).toContain('Open another PDF');
    window.dispatchEvent(fileDrag('dragover'));
    await TestBed.inject(ApplicationRef).whenStable();
    expect(page.querySelector('.drop-target')?.textContent).toContain('Drop the PDF to inspect it');
    expect(page.querySelector('.bar')?.classList).toContain('bar_dragging');
    window.dispatchEvent(fileDrag('drop'));
    await TestBed.inject(ApplicationRef).whenStable();
    expect(page.querySelector('.drop-target')).toBeNull();
    expect(page.querySelector('.masthead button')?.textContent).toContain('Open another PDF');
  });

  it('shows alerts in the table and in the summary', async () => {
    const report = fakeReport([
      fakeFont({
        category: 'not-embedded',
        program: null,
        alerts: [{ code: 'not-embedded', severity: 'warning', message: 'Not embedded.' }],
      }),
    ]);
    const page = await showReport(report);
    expect(page.querySelector('app-font-table .pill')?.textContent).toContain('Not embedded');
    const lines = [...page.querySelectorAll('.verdict .line')].map((l) => visibleText(l));
    expect(lines[0]).toContain('1 font is not embedded');
    expect(lines[1]).toContain('1 warning');
  });
});
