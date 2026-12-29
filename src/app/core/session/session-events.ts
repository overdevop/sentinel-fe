import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class SessionEvents {
  private readonly unauthenticated = new Subject<void>();

  private readonly organizationDenied = new Subject<void>();

  /** Emite cuando la API responde que no hay una sesión válida. */
  readonly unauthenticated$ = this.unauthenticated.asObservable();

  /** Emite cuando la API rechaza la organización activa: las membresías conocidas ya no son válidas. */
  readonly organizationDenied$ = this.organizationDenied.asObservable();

  notifyOrganizationDenied(): void {
    this.organizationDenied.next();
  }

  notifyUnauthenticated(): void {
    this.unauthenticated.next();
  }
}
