import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class SessionEvents {
  private readonly unauthenticated = new Subject<void>();

  /** Emite cuando la API responde que no hay una sesión válida. */
  readonly unauthenticated$ = this.unauthenticated.asObservable();

  notifyUnauthenticated(): void {
    this.unauthenticated.next();
  }
}
