import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { TuiButton, TuiIcon, TuiLoader, TuiRoot } from '@taiga-ui/core';
import { AnalysisService, LARGE_FILE_BYTES } from './analysis.service';
import { DropZone } from './report/drop-zone';
import { DocumentInfoList } from './report/document-info';
import { FontTable } from './report/font-table';
import { formatBytes } from './report/format';
import { ReportSummary } from './report/report-summary';
import { ThemeSwitch } from './shell/theme-switch';

const ERROR_TITLES: Record<string, string> = {
  'not-pdf': 'This file is not a PDF',
  encrypted: 'This PDF is encrypted',
  corrupted: 'This PDF could not be read',
  read: 'The file could not be opened',
  worker: 'The analysis failed',
};

@Component({
  selector: 'app-root',
  imports: [TuiRoot, TuiButton, TuiIcon, TuiLoader, DropZone, ReportSummary, FontTable, DocumentInfoList, ThemeSwitch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  styleUrl: './app.scss',
  host: {
    '(window:dragover)': 'onWindowDrag($event)',
    '(window:drop)': 'onWindowDrop($event)',
  },
})
export class App {
  protected readonly analysis = inject(AnalysisService);
  protected readonly state = this.analysis.state;
  protected readonly largeLimit = formatBytes(LARGE_FILE_BYTES);
  protected readonly formatBytes = formatBytes;

  protected readonly report = computed(() => {
    const state = this.state();
    return state.status === 'done' ? state.report : null;
  });
  protected readonly failureState = computed(() => {
    const state = this.state();
    return state.status === 'error' ? state : null;
  });
  protected readonly pendingFile = computed(() => {
    const state = this.state();
    return state.status === 'confirm-large' ? state.file : null;
  });
  protected readonly analyzingName = computed(() => {
    const state = this.state();
    return state.status === 'analyzing' ? state.fileName : '';
  });

  protected readonly errorTitle = computed(() => {
    const state = this.state();
    return state.status === 'error' ? (ERROR_TITLES[state.code] ?? 'The analysis failed') : '';
  });

  /** Screen-reader announcement of the current state. */
  protected readonly announcement = computed(() => {
    const state = this.state();
    switch (state.status) {
      case 'analyzing':
        return `Analyzing ${state.fileName}…`;
      case 'done':
        return `Analysis complete. ${state.report.summary.verdict.headline}. ${state.report.summary.verdict.detail}`;
      case 'error':
        return `${this.errorTitle()}. ${state.message}`;
      case 'confirm-large':
        return 'This file is large: confirm to analyze it.';
      default:
        return '';
    }
  });

  constructor() {
    // Move focus to the summary heading once a report is shown.
    effect(() => {
      if (this.state().status === 'done') queueMicrotask(() => document.getElementById('summary-title')?.focus());
    });
  }

  protected readonly fileFacts = computed(() => {
    const doc = this.report()?.document;
    if (!doc) return '';
    const pages = `${doc.pageCount} ${doc.pageCount === 1 ? 'page' : 'pages'}`;
    return [pages, doc.pdfVersion ? `PDF ${doc.pdfVersion}` : null, formatBytes(doc.fileSize)].filter(Boolean).join(' · ');
  });

  protected onPick(input: HTMLInputElement): void {
    const file = input.files?.[0];
    if (file) this.open(file);
    input.value = '';
  }

  protected open(file: File): void {
    this.analysis.open(file);
  }

  /** True while a file is dragged over the page: the header button turns into a drop zone. */
  protected readonly draggingFile = signal(false);
  /** True while that file is over the header drop zone itself. */
  protected readonly overDropTarget = signal(false);
  private dragTimer: ReturnType<typeof setTimeout> | undefined;

  protected onWindowDrag(event: DragEvent): void {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    this.draggingFile.set(true);
    // dragover fires continuously while a file is over the page; when it stops
    // (the pointer left the window, or the drag was cancelled), end the state.
    clearTimeout(this.dragTimer);
    this.dragTimer = setTimeout(() => this.endDrag(), 250);
  }

  /** Dropping a file anywhere on the page analyzes it, instead of opening it in the tab. */
  protected onWindowDrop(event: DragEvent): void {
    this.endDrag();
    if (event.defaultPrevented) return;
    const file = event.dataTransfer?.files?.[0];
    if (!file) return;
    event.preventDefault();
    this.open(file);
  }

  private endDrag(): void {
    clearTimeout(this.dragTimer);
    this.draggingFile.set(false);
    this.overDropTarget.set(false);
  }
}
