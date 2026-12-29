import { inject } from '@angular/core';
import { CanActivateFn, RedirectCommand, Router } from '@angular/router';
import { Observable, catchError, map, of } from 'rxjs';
import { safeReturnUrl } from './return-url';
import { Session } from './session';

/*
 * Estos guards solo evitan mostrar pantallas que no corresponden. No protegen los datos: cualquiera puede
 * alterar el código del navegador. La autorización la aplica el backend en cada solicitud.
 */

/** Exige una sesión y conserva la ruta solicitada. */
export const requireSession: CanActivateFn = (_route, state) => {
  const router = inject(Router);

  return resolve(
    state.url,
    router,
    (hasSession) =>
      hasSession || router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } }),
  );
};

/** Quien ya inició sesión no necesita volver a hacerlo. */
export const requireNoSession: CanActivateFn = (route, state) => {
  const router = inject(Router);

  return resolve(state.url, router, (hasSession) =>
    hasSession ? router.parseUrl(safeReturnUrl(route.queryParamMap.get('returnUrl'))) : true,
  );
};

function resolve<T>(
  url: string,
  router: Router,
  decide: (hasSession: boolean) => T,
): Observable<T | RedirectCommand> {
  return inject(Session)
    .ensureLoaded()
    .pipe(
      map((user) => decide(user !== null)),
      // No se sabe si hay sesión: no se trata como cerrada. La URL se conserva para reintentar.
      catchError(() =>
        of(
          new RedirectCommand(
            router.createUrlTree(['/no-disponible'], { queryParams: { returnUrl: url } }),
            { skipLocationChange: true },
          ),
        ),
      ),
    );
}
