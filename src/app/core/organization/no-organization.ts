import { Component, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { Session } from '../session/session';

@Component({
  selector: 'app-no-organization',
  template: `
    <h1>No perteneces a ninguna organización</h1>
    @if (session.user()?.isPlatformAdmin) {
      <p>
        Tu cuenta administra la plataforma, pero ese rol no da acceso a los datos de una
        organización. Para consultarlos necesitas una membresía activa.
      </p>
    } @else {
      <p>
        Tu cuenta funciona, pero no tiene una membresía activa. Pide acceso a quien administre tu
        organización.
      </p>
    }
    <button class="button" type="button" [disabled]="checking()" (click)="check()">
      Volver a comprobar
    </button>
    <p role="status">{{ result() }}</p>
  `,
})
export class NoOrganization {
  protected readonly session = inject(Session);
  protected readonly checking = signal(false);
  protected readonly result = signal('');

  protected check(): void {
    this.checking.set(true);
    this.result.set('');
    this.session
      .refresh()
      .pipe(finalize(() => this.checking.set(false)))
      .subscribe({
        next: () => this.result.set('Todavía no tienes una membresía activa.'),
        error: () => this.result.set('No se pudo comprobar. Inténtalo de nuevo.'),
      });
  }
}
