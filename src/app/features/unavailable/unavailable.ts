import { Component, inject, input } from '@angular/core';
import { Router } from '@angular/router';

@Component({
  selector: 'app-unavailable',
  template: `
    <main class="page">
      <h1>SENTINEL no está disponible</h1>
      <p>No se pudo comprobar tu sesión. Revisa tu conexión e inténtalo de nuevo.</p>
      <button class="button" type="button" (click)="retry()">Reintentar</button>
    </main>
  `,
})
export class Unavailable {
  readonly returnUrl = input<string>();

  private readonly router = inject(Router);

  protected retry(): void {
    // Solo se usa como ruta interna: el router no navega a otros sitios.
    void this.router.navigateByUrl(this.returnUrl() ?? '/', { onSameUrlNavigation: 'reload' });
  }
}
