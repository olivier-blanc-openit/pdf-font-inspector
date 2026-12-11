import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DocumentInfo } from '../analysis/model';
import { formatBytes, formatPdfDate } from './format';
import { GLOSSARY } from './glossary';
import { Term } from './term';

interface Row {
  readonly label: string;
  readonly value: string;
  readonly help?: string;
}

/** Document metadata as a single-column key/value list. */
@Component({
  selector: 'app-document-info',
  imports: [Term],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 id="document-title">Document</h2>
    <dl class="kv" aria-labelledby="document-title">
      @for (row of rows(); track row.label) {
        <dt>
          @if (row.help) {
            <app-term [help]="row.help">{{ row.label }}</app-term>
          } @else {
            {{ row.label }}
          }
        </dt>
        <dd>{{ row.value }}</dd>
      }
    </dl>
  `,
  styles: `
    :host {
      display: grid;
      gap: 0.5rem;
      max-width: 52rem;
    }
    h2 {
      font-size: 1.25rem;
    }
  `,
})
export class DocumentInfoList {
  readonly document = input.required<DocumentInfo>();

  protected readonly rows = computed(() => {
    const doc = this.document();
    const rows: Row[] = [];
    const add = (label: string, value: string | null | undefined, help?: string) => {
      if (value) rows.push({ label, value, help });
    };
    add('File', doc.fileName ? `${doc.fileName} (${formatBytes(doc.fileSize)})` : formatBytes(doc.fileSize));
    add('Pages', String(doc.pageCount));
    add('PDF version', doc.pdfVersion);
    add('Title', doc.title);
    add('Author', doc.author);
    add('Subject', doc.subject);
    add('Keywords', doc.keywords);
    add('Creator', doc.creator, GLOSSARY.creator);
    add('Producer', doc.producer, GLOSSARY.producer);
    add('Created', formatPdfDate(doc.creationDate));
    add('Modified', formatPdfDate(doc.modDate));
    return rows;
  });
}
