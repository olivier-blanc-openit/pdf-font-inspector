import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { TUI_DARK_MODE, TUI_DARK_MODE_KEY, TuiIcon } from '@taiga-ui/core';
import { TuiSegmented } from '@taiga-ui/kit';

export type ThemeChoice = 'system' | 'light' | 'dark';

const CHOICES: { value: ThemeChoice; label: string; icon: string }[] = [
  { value: 'system', label: 'System', icon: '@tui.monitor' },
  { value: 'light', label: 'Light', icon: '@tui.sun' },
  { value: 'dark', label: 'Dark', icon: '@tui.moon' },
];

/**
 * System / light / dark switch. Taiga's TUI_DARK_MODE follows the system until
 * a choice is pinned (stored in localStorage); "System" removes the pin.
 */
@Component({
  selector: 'app-theme-switch',
  imports: [TuiSegmented, TuiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <tui-segmented size="s" [activeItemIndex]="index()" role="group" aria-label="Color theme">
      @for (choice of choices; track choice.value) {
        <button type="button" [attr.aria-pressed]="choice.value === current()" [title]="choice.label + ' theme'" (click)="select(choice.value)">
          <tui-icon [icon]="choice.icon" aria-hidden="true" />
          <span class="label">{{ choice.label }}</span>
        </button>
      }
    </tui-segmented>
  `,
  styles: `
    /* Room between icon and label, and between the three choices. */
    :host tui-segmented > button {
      display: inline-flex;
      align-items: center;
      gap: 0.4375rem;
      padding-inline: 0.875rem;
    }
    tui-icon {
      font-size: 1rem;
    }
  `,
})
export class ThemeSwitch {
  private readonly dark = inject(TUI_DARK_MODE);
  private readonly key = inject(TUI_DARK_MODE_KEY);
  protected readonly choices = CHOICES;
  protected readonly current = signal<ThemeChoice>(this.readChoice());
  protected readonly index = computed(() => CHOICES.findIndex((c) => c.value === this.current()));

  protected select(choice: ThemeChoice): void {
    this.current.set(choice);
    if (choice === 'system') {
      this.dark.reset(); // forgets the pinned choice and applies the system preference
    } else {
      this.dark.set(choice === 'dark');
    }
  }

  private readChoice(): ThemeChoice {
    try {
      const saved = globalThis.localStorage?.getItem(this.key);
      return saved === 'true' ? 'dark' : saved === 'false' ? 'light' : 'system';
    } catch {
      return 'system';
    }
  }
}
