import { Injectable, signal } from '@angular/core';
import { Id } from '../api/generated/types.gen';

/**
 * Organización que la persona está consultando. Expresa una preferencia: el backend comprueba el
 * acceso en cada solicitud. Vive solo en memoria.
 */
@Injectable({ providedIn: 'root' })
export class ActiveOrganization {
  private readonly selected = signal<Id | null>(null);

  readonly id = this.selected.asReadonly();

  select(id: Id | null): void {
    this.selected.set(id);
  }
}
