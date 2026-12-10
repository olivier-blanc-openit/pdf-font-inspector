import { TestBed } from '@angular/core/testing';
import { fakeReport } from '../testing/fake-report';
import { ANALYSIS_WORKER_FACTORY, AnalysisService, AnalysisWorker, LARGE_FILE_BYTES } from './analysis.service';
import type { WorkerRequest } from './workers/analysis-messages';

class FakeWorker implements AnalysisWorker {
  onmessage: AnalysisWorker['onmessage'] = null;
  onerror: AnalysisWorker['onerror'] = null;
  readonly requests: WorkerRequest[] = [];
  terminated = false;

  postMessage(message: WorkerRequest): void {
    this.requests.push(message);
  }

  terminate(): void {
    this.terminated = true;
  }

  reply(data: unknown): void {
    this.onmessage?.({ data } as MessageEvent);
  }
}

function pdfFile(name = 'a.pdf', size = 10): File {
  return new File([new Uint8Array(size)], name, { type: 'application/pdf' });
}

async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve));
}

describe('AnalysisService', () => {
  let workers: FakeWorker[];
  let service: AnalysisService;

  beforeEach(() => {
    workers = [];
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ANALYSIS_WORKER_FACTORY,
          useValue: () => {
            const worker = new FakeWorker();
            workers.push(worker);
            return worker;
          },
        },
      ],
    });
    service = TestBed.inject(AnalysisService);
  });

  it('sends the file to the worker and exposes the report', async () => {
    service.open(pdfFile('poster.pdf'));
    expect(service.state()).toEqual({ status: 'analyzing', fileName: 'poster.pdf' });
    await settle();
    const request = workers[0].requests[0];
    expect(request.fileName).toBe('poster.pdf');
    expect(request.buffer.byteLength).toBe(10);
    const report = fakeReport();
    workers[0].reply({ id: request.id, ok: true, report });
    expect(service.state()).toEqual({ status: 'done', report });
  });

  it('reports analysis errors with their code', async () => {
    service.open(pdfFile('locked.pdf'));
    await settle();
    workers[0].reply({ id: workers[0].requests[0].id, ok: false, code: 'encrypted', message: 'Encrypted.' });
    expect(service.state()).toEqual({ status: 'error', fileName: 'locked.pdf', code: 'encrypted', message: 'Encrypted.' });
  });

  it('ignores the answer for a file that was replaced', async () => {
    service.open(pdfFile('first.pdf'));
    await settle();
    service.open(pdfFile('second.pdf'));
    await settle();
    const [first, second] = workers[0].requests;
    workers[0].reply({ id: first.id, ok: true, report: fakeReport() });
    expect(service.state().status).toBe('analyzing');
    workers[0].reply({ id: second.id, ok: false, code: 'not-pdf', message: 'No.' });
    expect(service.state()).toMatchObject({ status: 'error', fileName: 'second.pdf' });
  });

  it('asks for a confirmation before analyzing a large file', () => {
    const file = pdfFile('huge.pdf');
    Object.defineProperty(file, 'size', { value: LARGE_FILE_BYTES + 1 });
    service.open(file);
    expect(service.state()).toEqual({ status: 'confirm-large', file });
    expect(workers).toHaveLength(0);
    service.reset();
    expect(service.state()).toEqual({ status: 'idle' });
  });

  it('recovers from a worker crash with a new worker', async () => {
    service.open(pdfFile());
    await settle();
    workers[0].onerror?.({ message: 'Out of memory', preventDefault: () => undefined } as ErrorEvent);
    expect(workers[0].terminated).toBe(true);
    expect(service.state()).toMatchObject({ status: 'error', code: 'worker', message: 'Out of memory' });
    service.open(pdfFile());
    await settle();
    expect(workers).toHaveLength(2);
  });
});
