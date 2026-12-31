import { Injectable, inject, signal } from '@angular/core';
import { CanActivateFn, RedirectCommand, Router } from '@angular/router';

/**
 * Token de un enlace de activación o recuperación. Permite definir la contraseña de una cuenta: solo existe en
 * memoria, y no debe llegar a una URL, al almacenamiento del navegador ni a un mensaje.
 */
@Injectable({ providedIn: 'root' })
export class ActivationToken {
  private readonly current = signal<string | null>(null);
  readonly value = this.current.asReadonly();

  set(token: string | null): void {
    this.current.set(token);
  }

  clear(): void {
    this.current.set(null);
  }
}

/** Toma el token del fragmento y lo retira de la barra de direcciones y del historial antes de cargar la página. */
export const takeActivationToken: CanActivateFn = (route) => {
  if (route.fragment === null) return true;

  inject(ActivationToken).set(new URLSearchParams(route.fragment).get('token'));

  // Con la página ya abierta, un enlace nuevo lleva a la misma ruta: sin "reload" el token seguiría en la dirección.
  return new RedirectCommand(inject(Router).createUrlTree(['/activar']), {
    replaceUrl: true,
    onSameUrlNavigation: 'reload',
  });
};
