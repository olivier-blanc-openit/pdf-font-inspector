import { ChangeDetectionStrategy, Component, output, signal } from '@angular/core';
import { TuiButton, TuiIcon } from '@taiga-ui/core';

/** Drag-and-drop area with a keyboard-accessible file picker. Accepts one PDF. */
@Component({
  selector: 'app-drop-zone',
  imports: [TuiButton, TuiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="zone"
      [class.zone_active]="dragging()"
      (dragenter)="onDragOver($event)"
      (dragover)="onDragOver($event)"
      (dragleave)="onDragLeave($event)"
      (drop)="onDrop($event)"
    >
      <tui-icon icon="@tui.file-up" class="icon" aria-hidden="true" />
      <div class="text">
        <p class="title">Drop a PDF here</p>
        <p class="hint">or choose a file. It stays on your computer: nothing is uploaded.</p>
      </div>
      <button tuiButton type="button" size="m" (click)="picker.click()">
        Choose a PDF
      </button>
      <input
        #picker
        class="visually-hidden"
        type="file"
        accept="application/pdf,.pdf"
        tabindex="-1"
        aria-hidden="true"
        (change)="onPick(picker)"
      />
    </div>
  `,
  styles: `
    .zone {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 0.75rem 1rem;
      padding: 2rem 1.5rem;
      border: 2px dashed var(--tui-border-normal);
      border-radius: 1rem;
      background: var(--app-surface-muted);
      text-align: center;
      transition: border-color var(--tui-duration), background var(--tui-duration);
    }
    .zone_active {
      border-color: var(--tui-border-focus);
      background: var(--tui-background-neutral-1);
    }
    .icon {
      font-size: 2rem;
      color: var(--tui-text-action);
    }
    .text {
      flex-basis: 100%;
      min-width: 0;
    }
    .title {
      margin: 0;
      font: var(--tui-typography-ui-l);
      font-weight: 700;
    }
    .hint {
      margin: 0.25rem 0 0;
      color: var(--tui-text-secondary);
    }
  `,
})
export class DropZone {
  readonly fileSelected = output<File>();
  protected readonly dragging = signal(false);

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    this.dragging.set(true);
  }

  protected onDragLeave(event: DragEvent): void {
    const target = event.currentTarget as HTMLElement;
    if (!target.contains(event.relatedTarget as Node | null)) this.dragging.set(false);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) this.fileSelected.emit(file);
  }

  protected onPick(input: HTMLInputElement): void {
    const file = input.files?.[0];
    if (file) this.fileSelected.emit(file);
    input.value = '';
  }
}
