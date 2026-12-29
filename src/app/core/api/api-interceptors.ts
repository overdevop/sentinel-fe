import {
  HttpErrorResponse,
  HttpHandlerFn,
  HttpInterceptorFn,
  HttpRequest,
  HttpResponse,
  HttpXsrfTokenExtractor,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable, catchError, filter, switchMap, take, takeUntil, throwError } from 'rxjs';
import { APP_CONFIG } from '../config/app-config';
import { ActiveOrganization } from '../organization/active-organization';
import { SessionEvents } from '../session/session-events';
import { ApiError } from './api-error';

const CSRF_COOKIE_URL = '/sanctum/csrf-cookie';
const CSRF_HEADER = 'X-XSRF-TOKEN';

/** Rutas de la API que no dependen de una organización. */
const WITHOUT_ORGANIZATION = /^\/(me|health|platform)(\/|$)/;

/** Convierte cualquier fallo en `ApiError` y avisa si la sesión dejó de ser válida. */
export const errorInterceptor: HttpInterceptorFn = (request, next) => {
  const session = inject(SessionEvents);

  return next(request).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse)) return throwError(() => error);
      if (error.status === 401) session.notifyUnauthenticated();

      const apiError = ApiError.from(error);
      if (apiError.code === 'ORGANIZATION_ACCESS_DENIED') session.notifyOrganizationDenied();

      return throwError(() => apiError);
    }),
  );
};

export const organizationInterceptor: HttpInterceptorFn = (request, next) => {
  const { apiBaseUrl } = inject(APP_CONFIG);
  const active = inject(ActiveOrganization);
  const organization = active.id();
  const path = request.url.startsWith(`${apiBaseUrl}/`)
    ? request.url.slice(apiBaseUrl.length)
    : null;

  if (organization === null || path === null || WITHOUT_ORGANIZATION.test(path)) {
    return next(request);
  }

  const response = next(request.clone({ setHeaders: { 'X-Organization-Id': organization } }));

  // Una respuesta tardía de la organización anterior no debe llegar a la pantalla. Una escritura no se
  // interrumpe, porque el servidor pudo haberla aplicado.
  return request.method === 'GET' ? response.pipe(takeUntil(active.changed$)) : response;
};

/**
 * Obtiene el token CSRF antes de la primera escritura y lo renueva una sola vez si venció. Repetir la
 * solicitud es seguro: un 419 se responde antes de procesarla.
 */
export const csrfInterceptor: HttpInterceptorFn = (request, next) => {
  const { apiBaseUrl } = inject(APP_CONFIG);
  const isRead = request.method === 'GET' || request.method === 'HEAD';
  // El token no debe salir hacia otro origen.
  const isApi = [`${apiBaseUrl}/`, '/auth/'].some((prefix) => request.url.startsWith(prefix));

  if (isRead || !isApi) return next(request);

  const tokens = inject(HttpXsrfTokenExtractor);
  const send = () => {
    const token = tokens.getToken();
    return next(token ? request.clone({ setHeaders: { [CSRF_HEADER]: token } }) : request);
  };
  const sendWithRetry = () =>
    send().pipe(
      catchError((error: unknown) =>
        error instanceof HttpErrorResponse && error.status === 419
          ? renewToken(next).pipe(switchMap(send))
          : throwError(() => error),
      ),
    );

  return tokens.getToken() ? sendWithRetry() : renewToken(next).pipe(switchMap(sendWithRetry));
};

function renewToken(next: HttpHandlerFn): Observable<unknown> {
  return next(new HttpRequest('GET', CSRF_COOKIE_URL)).pipe(
    filter((event) => event instanceof HttpResponse),
    take(1),
  );
}
