import { Component, computed, input } from '@angular/core';
import { Freshness } from '../../core/api/generated/types.gen';
import { StateKind, StateMessage } from './state-message';

interface Notice {
  readonly kind: StateKind;
  readonly title: string;
  readonly text: string;
}

const NOTICES: Record<Exclude<Freshness['state'], 'current'>, Notice> = {
  never_synced: {
    kind: 'never',
    title: 'Nunca sincronizado',
    text: 'Todavía no se han obtenido datos del proveedor. No significa que no existan.',
  },
  syncing: {
    kind: 'loading',
    title: 'Sincronizando',
    text: 'Se están obteniendo datos del proveedor. Lo que ves puede cambiar.',
  },
  stale: {
    kind: 'stale',
    title: 'Datos desactualizados',
    text: 'El estado actual puede ser distinto.',
  },
  partial: {
    kind: 'partial',
    title: 'Datos parciales',
    text: 'Falta información del proveedor. Las listas y los totales pueden estar incompletos.',
  },
  forbidden: {
    kind: 'denied',
    title: 'El proveedor denegó el acceso',
    text: 'SENTINEL no tiene permiso para actualizar estos datos.',
  },
  error: {
    kind: 'error',
    title: 'No se pudo sincronizar',
    text: 'Falló la última actualización desde el proveedor.',
  },
};

/** Avisa cuando los datos sincronizados no están al día. Si lo están, solo indica la fecha. */
@Component({
  selector: 'app-freshness-notice',
  imports: [StateMessage],
  template: `
    @if (notice(); as notice) {
      <app-state-message [kind]="notice.kind" [title]="notice.title">
        <p>{{ notice.text }}</p>
        <p>
          Última sincronización correcta:
          @if (lastSync(); as date) {
            <time [attr.datetime]="freshness().lastSuccessfulSyncAt">{{ date }}</time>
          } @else {
            ninguna conocida
          }
        </p>
      </app-state-message>
    } @else {
      <p class="current">
        Actualizado:
        @if (lastSync(); as date) {
          <time [attr.datetime]="freshness().lastSuccessfulSyncAt">{{ date }}</time>
        } @else {
          fecha desconocida
        }
      </p>
    }
  `,
  styles: `
    p {
      margin: 0;
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }

    .current {
      margin-bottom: var(--space-4);
    }
  `,
})
export class FreshnessNotice {
  readonly freshness = input.required<Freshness>();

  protected readonly notice = computed(() => {
    const { state } = this.freshness();
    return state === 'current' ? null : NOTICES[state];
  });
  protected readonly lastSync = computed(() => {
    const date = new Date(this.freshness().lastSuccessfulSyncAt ?? NaN);
    if (Number.isNaN(date.getTime())) return null;
    return new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
  });
}
