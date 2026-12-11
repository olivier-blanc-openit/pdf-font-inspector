import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TuiHint } from '@taiga-ui/core';

let nextId = 0;

/**
 * A word with an explanation: dotted underline, tooltip on hover and on
 * keyboard focus, and the explanation linked with aria-describedby for screen
 * readers. Usage: <app-term [help]="text">Subset</app-term>
 */
@Component({
  selector: 'app-term',
  imports: [TuiHint],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span
      class="term"
      tabindex="0"
      [tuiHint]="help()"
      tuiHintDirection="top"
      tuiHintDescribe
      [attr.aria-describedby]="id"
      ><ng-content
    /></span>
    <span class="visually-hidden" [id]="id">{{ help() }}</span>
  `,
  styles: `
    .term {
      text-decoration: underline dotted;
      text-decoration-color: var(--tui-text-tertiary);
      text-underline-offset: 0.2em;
      cursor: help;
      border-radius: 0.25rem;
    }
  `,
})
export class Term {
  readonly help = input.required<string>();
  protected readonly id = `term-help-${++nextId}`;
}
