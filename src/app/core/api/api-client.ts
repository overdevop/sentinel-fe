import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { APP_CONFIG } from '../config/app-config';

/** Forma de los tipos `*Data` generados desde el contrato. */
interface Operation {
  readonly url: string;
  readonly body?: unknown;
  readonly path?: unknown;
  readonly query?: unknown;
}

/** Parte de una operación que indica quien llama. Es obligatoria si el contrato la exige. */
type Options<T extends Operation> = Pick<T, Extract<keyof T, 'body' | 'path' | 'query'>>;

type Arguments<T extends Operation> =
  Record<never, never> extends Options<T> ? [options?: Options<T>] : [options: Options<T>];

/**
 * Único acceso a la API. Las rutas, los parámetros y las respuestas se comprueban con los tipos del
 * contrato:
 *
 *     api.get<GetMeData, GetMeResponses>('/me')
 *
 * Los errores llegan siempre como `ApiError`.
 */
@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(APP_CONFIG).apiBaseUrl;

  get<T extends Operation, R>(url: T['url'], ...args: Arguments<T>): Observable<R[keyof R]> {
    return this.request<R>('GET', url, args[0]);
  }

  post<T extends Operation, R>(url: T['url'], ...args: Arguments<T>): Observable<R[keyof R]> {
    return this.request<R>('POST', url, args[0]);
  }

  patch<T extends Operation, R>(url: T['url'], ...args: Arguments<T>): Observable<R[keyof R]> {
    return this.request<R>('PATCH', url, args[0]);
  }

  private request<R>(
    method: string,
    url: string,
    options: Omit<Operation, 'url'> = {},
  ): Observable<R[keyof R]> {
    return this.http.request<R[keyof R]>(method, this.resolve(url, options.path), {
      body: options.body,
      params: toParams(options.query),
      // Al volver atrás, el navegador podría mostrar datos guardados de una sesión ya cerrada.
      cache: 'no-store',
    });
  }

  private resolve(url: string, path: unknown): string {
    const values = new Map(Object.entries(path ?? {}));
    const resolved = url.replace(/\{(\w+)\}/g, (_, name: string) => {
      const value: unknown = values.get(name);
      // Un valor vacío o relativo cambiaría la ruta solicitada.
      if (typeof value !== 'string' || ['', '.', '..'].includes(value)) {
        throw new TypeError(`Falta un valor válido para "${name}" en ${url}`);
      }
      return encodeURIComponent(value);
    });

    // Las rutas de sesión están fuera de la API versionada.
    return /^\/(auth|sanctum)\//.test(url) ? resolved : this.baseUrl + resolved;
  }
}

function toParams(query: unknown): HttpParams {
  return Object.entries(query ?? {}).reduce(
    (params, [name, value]) =>
      value === undefined || value === null ? params : params.set(name, String(value)),
    new HttpParams(),
  );
}
