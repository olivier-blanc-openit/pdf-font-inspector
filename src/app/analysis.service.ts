import { DestroyRef, inject, Injectable, InjectionToken, signal } from '@angular/core';
import type { AnalysisErrorCode, FontReport } from './analysis/model';
import type { WorkerRequest, WorkerResponse } from './workers/analysis-messages';

/** Files above this size need a confirmation (100 MB). */
export const LARGE_FILE_BYTES = 100 * 1024 * 1024;

export type AnalysisFailure = AnalysisErrorCode | 'read' | 'worker';

export type AnalysisState =
  | { readonly status: 'idle' }
  | { readonly status: 'confirm-large'; readonly file: File }
  | { readonly status: 'analyzing'; readonly fileName: string }
  | { readonly status: 'done'; readonly report: FontReport }
  | { readonly status: 'error'; readonly fileName: string; readonly code: AnalysisFailure; readonly message: string };

/** Minimal worker surface, so tests can provide a fake. */
export interface AnalysisWorker {
  onmessage: ((event: MessageEvent<WorkerResponse>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  postMessage(message: WorkerRequest, transfer: Transferable[]): void;
  terminate(): void;
}

export const ANALYSIS_WORKER_FACTORY = new InjectionToken<() => AnalysisWorker>('ANALYSIS_WORKER_FACTORY', {
  factory: () => () =>
    new Worker(new URL('./workers/analysis.worker', import.meta.url), { type: 'module' }) as unknown as AnalysisWorker,
});

/** Runs the analysis in a Web Worker and exposes its state as a signal. */
@Injectable({ providedIn: 'root' })
export class AnalysisService {
  private readonly createWorker = inject(ANALYSIS_WORKER_FACTORY);
  private worker: AnalysisWorker | null = null;
  private currentId = 0;
  private currentFile = '';
  private readonly stateSignal = signal<AnalysisState>({ status: 'idle' });

  readonly state = this.stateSignal.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.worker?.terminate());
  }

  /** Starts the analysis, or asks for a confirmation first when the file is large. */
  open(file: File): void {
    if (file.size > LARGE_FILE_BYTES) {
      this.currentId += 1;
      this.stateSignal.set({ status: 'confirm-large', file });
      return;
    }
    void this.analyze(file);
  }

  async analyze(file: File): Promise<void> {
    const id = ++this.currentId;
    this.currentFile = file.name;
    this.stateSignal.set({ status: 'analyzing', fileName: file.name });
    let buffer: ArrayBuffer;
    try {
      buffer = await file.arrayBuffer();
    } catch (error) {
      if (id === this.currentId) this.fail('read', `The file could not be read: ${String(error)}`);
      return;
    }
    if (id !== this.currentId) return;
    try {
      this.ensureWorker().postMessage({ id, buffer, fileName: file.name }, [buffer]);
    } catch (error) {
      this.fail('worker', `The analysis could not start: ${String(error)}`);
    }
  }

  reset(): void {
    this.currentId += 1;
    this.stateSignal.set({ status: 'idle' });
  }

  private ensureWorker(): AnalysisWorker {
    if (this.worker) return this.worker;
    const worker = this.createWorker();
    worker.onmessage = ({ data }) => {
      if (data.id !== this.currentId) return;
      if (data.ok) this.stateSignal.set({ status: 'done', report: data.report });
      else this.fail(data.code, data.message);
    };
    worker.onerror = (event) => {
      event.preventDefault?.();
      worker.terminate();
      this.worker = null;
      this.fail('worker', event.message || 'The analysis stopped unexpectedly (the file may be too large for this tab).');
    };
    this.worker = worker;
    return worker;
  }

  private fail(code: AnalysisFailure, message: string): void {
    this.stateSignal.set({ status: 'error', fileName: this.currentFile, code, message });
  }
}
