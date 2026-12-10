import { TestBed } from '@angular/core/testing';
import { provideTaiga } from '@taiga-ui/core';
import { fakeFont, fakeReport } from '../testing/fake-report';
import { ANALYSIS_WORKER_FACTORY, AnalysisWorker } from './analysis.service';
import { App } from './app';
import type { WorkerRequest } from './workers/analysis-messages';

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

  it('shows the drop zone and the privacy statement first', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelector('h1')?.textContent).toContain('Inspect the fonts of a PDF');
    expect(page.textContent).toContain('nothing is uploaded');
    expect(page.querySelector('app-drop-zone button')?.textContent).toContain('Choose a PDF');
  });

  it('renders the verdict, counters and font cards of a report', async () => {
    const page = await showReport();
    expect(page.querySelector('#verdict-title')?.textContent).toContain('All fonts are embedded as subsets');
    const card = page.querySelector('app-font-card')!;
    expect(card.querySelector('h3')?.textContent).toContain('Example-Regular');
    expect(card.textContent).toContain('0 — Installable');
    expect(card.textContent).toContain('10 glyphs, 4 with outlines');
    expect(card.textContent).toContain('1–3');
    expect(card.textContent).toContain('Copyright Example');
  });

  it('renders values read from the PDF as text, never as HTML', async () => {
    const hostile = '<img src=x onerror="alert(1)">';
    const report = fakeReport([
      fakeFont({ name: hostile, baseName: hostile, subsetPrefix: null, program: { ...fakeFont().program!, names: { copyright: hostile } } }),
    ]);
    const page = await showReport({ ...report, document: { ...report.document, title: hostile, fileName: hostile } });
    expect(page.querySelector('main img')).toBeNull();
    expect(page.querySelector('app-font-card h3')?.textContent).toContain(hostile);
    expect(page.querySelector('.results-title')?.textContent).toContain(hostile);
  });

  it('lists alerts on the font card', async () => {
    const report = fakeReport([
      fakeFont({
        category: 'not-embedded',
        program: null,
        alerts: [{ code: 'not-embedded', severity: 'warning', message: 'Not embedded.' }],
      }),
    ]);
    const page = await showReport(report);
    expect(page.querySelector('.alert')?.textContent).toContain('Not embedded.');
    expect(page.querySelector('#verdict-title')?.textContent).toContain('1 font is not embedded');
  });
});
