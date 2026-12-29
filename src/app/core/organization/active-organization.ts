import { Injectable, computed, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { Id, MyMembership } from '../api/generated/types.gen';

const STORAGE_KEY = 'sentinel.organization';

/**
 * Organización que la persona está consultando. Expresa una preferencia: el backend comprueba el
 * acceso en cada solicitud.
 *
 * Se recuerda por pestaña, para poder consultar dos organizaciones a la vez. Solo se guarda su
 * identificador, y solo se acepta si figura entre las membresías recibidas de `/me`.
 */
@Injectable({ providedIn: 'root' })
export class ActiveOrganization {
  private readonly available = signal<readonly MyMembership[]>([]);
  private readonly selected = signal<Id | null>(null);
  private readonly lostName = signal<string | null>(null);
  private readonly changes = new Subject<void>();

  readonly memberships = this.available.asReadonly();
  readonly id = this.selected.asReadonly();
  readonly current = computed(() => this.find(this.selected()));
  /** Nombre de la organización que se consultaba, si se perdió el acceso a ella. */
  readonly lost = this.lostName.asReadonly();
  /** Emite al cambiar de organización: los datos anteriores dejan de ser válidos. */
  readonly changed$ = this.changes.asObservable();

  /** Aplica las membresías vigentes y conserva la selección solo si sigue siendo válida. */
  update(memberships: readonly MyMembership[]): void {
    const previous = this.current();
    this.available.set(memberships);

    const next =
      this.find(this.selected()) ?? this.find(readStorage()) ?? this.available()[0] ?? null;
    if (previous && previous.organization.id !== next?.organization.id) {
      this.lostName.set(previous.organization.name);
    }
    this.apply(next?.organization.id ?? null);
  }

  /** Una organización que no figura en las membresías se ignora. */
  select(id: Id): void {
    if (!this.find(id)) return;

    this.lostName.set(null);
    this.apply(id);
  }

  clear(): void {
    this.available.set([]);
    this.lostName.set(null);
    this.apply(null);
  }

  private find(id: Id | null): MyMembership | null {
    return this.available().find(({ organization }) => organization.id === id) ?? null;
  }

  private apply(id: Id | null): void {
    writeStorage(id);
    if (id === this.selected()) return;

    this.selected.set(id);
    this.changes.next();
  }
}

// El navegador puede bloquear el almacenamiento. En ese caso la selección no se recuerda al recargar.
function readStorage(): string | null {
  try {
    return sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStorage(id: Id | null): void {
  try {
    if (id === null) sessionStorage.removeItem(STORAGE_KEY);
    else sessionStorage.setItem(STORAGE_KEY, id);
  } catch {
    // Sin almacenamiento, la selección sigue vigente en memoria.
  }
}
