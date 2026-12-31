import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  ElementRef,
  ErrorHandler,
  Resource,
  TemplateRef,
  computed,
  contentChild,
  effect,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { ApiError } from '../../core/api/api-error';
import { Freshness } from '../../core/api/generated/types.gen';
import { FreshnessNotice } from './freshness-notice';
import { StateMessage } from './state-message';

/**
 * Muestra los datos de una consulta, o el motivo por el que no se ven:
 *
 *     <app-data-view [data]="users" [empty]="users.hasValue() && users.value().data.length === 0">
 *       <ng-template>…</ng-template>
 *     </app-data-view>
 *
 * El contenido solo se crea cuando hay datos: un error nunca parece una lista vacía.
 */
@Component({
  selector: 'app-data-view',
  imports: [NgTemplateOutlet, FreshnessNotice, StateMessage],
  templateUrl: './data-view.html',
  styleUrl: './data-view.scss',
})
export class DataView {
  readonly data = input.required<Resource<unknown> & { reload(): boolean }>();
  /** Si la consulta respondió sin elementos. */
  readonly empty = input(false);
  readonly emptyTitle = input('No hay datos');
  readonly emptyText = input('');
  /** `meta.freshness` de la respuesta. Solo existe en datos de un proveedor. */
  readonly freshness = input<Freshness | null | undefined>(null);

  protected readonly content = contentChild.required(TemplateRef);
  private readonly region = viewChild.required<ElementRef<HTMLElement>>('region');

  protected readonly state = computed(() => {
    const data = this.data();
    if (data.hasValue()) return this.empty() ? 'empty' : 'ready';
    if (data.isLoading() || data.status() === 'idle') return 'loading';
    return this.apiError()?.status === 403 ? 'denied' : 'error';
  });
  /**
   * Se sabe que no hay datos, no solo que no se recibieron. No se sabe si falta información o si nunca hubo una
   * sincronización correcta.
   */
  protected readonly knownEmpty = computed(() => {
    const freshness = this.freshness();
    if (!freshness || freshness.state === 'current') return true;
    if (freshness.state === 'never_synced' || freshness.state === 'partial') return false;
    return freshness.lastSuccessfulSyncAt !== null;
  });
  protected readonly apiError = computed(() => {
    const error = this.data().error();
    return error instanceof ApiError ? error : null;
  });
  protected readonly message = computed(
    () => this.apiError()?.message ?? 'Ocurrió un error inesperado. Inténtalo de nuevo.',
  );
  /** La referencia solo ayuda cuando el fallo es del servicio. */
  protected readonly reference = computed(() => {
    const error = this.apiError();
    return error && error.status >= 500 ? error.requestId : null;
  });

  constructor() {
    const errors = inject(ErrorHandler);
    effect(() => {
      // Un defecto de la aplicación no debe quedar oculto tras el mensaje.
      const error = this.data().error();
      if (error && !(error instanceof ApiError)) errors.handleError(error);
    });
  }

  protected retry(): void {
    // El botón desaparece: sin esto, el foco volvería al inicio de la página.
    this.region().nativeElement.focus();
    this.data().reload();
  }
}
