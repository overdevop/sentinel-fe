import { Component, computed, input } from '@angular/core';

/** Cada estado tiene su propio icono: el color nunca es la única diferencia. */
const ICONS = {
  loading: 'M12 3a9 9 0 1 0 9 9',
  empty: 'M4 13l3-8h10l3 8v6H4zM4 13h5a3 3 0 0 0 6 0h5',
  error: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v6M12 16.5v.5',
  denied: 'M6 11h12v9H6zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11',
  stale: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.5 2',
  partial: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v18M12 8h7.5M12 12h9M12 16h7.5',
  never: 'M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 9.5a4.3 4.3 0 0 1-.5 8.5zM9 21L16 5',
} as const;

export type StateKind = keyof typeof ICONS;

/** Icono, título y explicación de un estado. Quien lo usa decide cómo se anuncia. */
@Component({
  selector: 'app-state-message',
  template: `
    <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icon()" /></svg>
    <div>
      <p class="title">{{ title() }}</p>
      <ng-content />
    </div>
  `,
  styleUrl: './state-message.scss',
  host: { '[class]': 'kind()' },
})
export class StateMessage {
  readonly kind = input.required<StateKind>();
  readonly title = input.required<string>();

  protected readonly icon = computed(() => ICONS[this.kind()]);
}
