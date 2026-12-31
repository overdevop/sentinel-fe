import { Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import {
  EMPTY,
  Observable,
  Subject,
  catchError,
  exhaustMap,
  fromEvent,
  map,
  of,
  switchMap,
  takeUntil,
  tap,
  throwError,
} from 'rxjs';
import { ApiClient } from '../api/api-client';
import { ApiError } from '../api/api-error';
import {
  GetMeData,
  GetMeResponses,
  LoginData,
  LoginRequest,
  LoginResponses,
  LogoutData,
  LogoutResponses,
  Me,
} from '../api/generated/types.gen';
import { ActiveOrganization } from '../organization/active-organization';
import { SessionEvents } from './session-events';

export type SessionNotice = 'expired' | 'closed' | 'activated';

/**
 * Estado de la sesión en la interfaz. La sesión real vive en una cookie HttpOnly que esta aplicación no
 * puede leer: solo sabe lo que responde `/me`.
 */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);
  private readonly organization = inject(ActiveOrganization);

  /** `undefined` mientras no se haya consultado la API. */
  private readonly current = signal<Me | null | undefined>(undefined);
  private readonly ended = new Subject<void>();
  private readonly lastNotice = signal<SessionNotice | null>(null);

  readonly user = computed(() => this.current() ?? null);
  /** Por qué se pide iniciar sesión. */
  readonly notice = this.lastNotice.asReadonly();

  constructor() {
    const events = inject(SessionEvents);
    events.unauthenticated$.subscribe(() => this.expire());
    events.organizationDenied$
      // Si no se puede actualizar, se conserva lo que ya se mostraba: el backend sigue negando el acceso.
      .pipe(exhaustMap(() => this.refresh().pipe(catchError(() => EMPTY))))
      .subscribe();

    fromEvent<PageTransitionEvent>(window, 'pageshow')
      .pipe(takeUntilDestroyed())
      .subscribe((event) => {
        if (event.persisted) this.recheck();
      });
  }

  /** Usuario actual, o `null` si no hay sesión. Falla si no se puede saber. */
  ensureLoaded(): Observable<Me | null> {
    const current = this.current();
    if (current !== undefined) return of(current);

    return this.fetchUser().pipe(
      catchError((error: unknown) => {
        if (!(error instanceof ApiError) || error.status !== 401) return throwError(() => error);
        this.current.set(null);

        return of(null);
      }),
    );
  }

  login(credentials: LoginRequest): Observable<Me> {
    return this.api
      .post<LoginData, LoginResponses>('/auth/login', { body: credentials })
      .pipe(switchMap(() => this.fetchUser()));
  }

  /** Cierra la sesión y lleva al inicio de sesión. */
  logout(): Observable<void> {
    return this.close().pipe(
      tap(() => void this.router.navigateByUrl('/login', { replaceUrl: true })),
    );
  }

  /**
   * Cierra la sesión sin salir de la página. Si la API no confirma el cierre, la sesión sigue abierta y se
   * informa el error.
   */
  close(): Observable<void> {
    return this.api.post<LogoutData, LogoutResponses>('/auth/logout').pipe(
      map(() => undefined),
      tap(() => this.clear('closed')),
    );
  }

  /** Definir la contraseña no inicia sesión: la persona entra después con ella. */
  requestLoginAfterActivation(): void {
    this.lastNotice.set('activated');
    void this.router.navigateByUrl('/login', { replaceUrl: true });
  }

  /** Vuelve a pedir el usuario y sus membresías. */
  refresh(): Observable<Me> {
    return this.fetchUser();
  }

  private fetchUser(): Observable<Me> {
    return this.api.get<GetMeData, GetMeResponses>('/me').pipe(
      map((response) => response.data),
      // Una respuesta tardía no debe restaurar una sesión que ya terminó.
      takeUntil(this.ended),
      tap((user) => {
        // Otra persona pudo iniciar sesión en este navegador: no hereda la organización elegida.
        const previous = this.current();
        if (previous && previous.id !== user.id) this.organization.clear();
        this.organization.update(user.memberships);
        this.current.set(user);
        this.lastNotice.set(null);
      }),
    );
  }

  /** El navegador restauró la página tal como estaba: la sesión pudo cerrarse mientras tanto. */
  private recheck(): void {
    if (!this.current()) {
      this.current.set(undefined);
      return;
    }

    this.fetchUser().subscribe({
      error: (error: unknown) => {
        // Con un 401, expire() ya limpió la sesión y redirigió con el aviso.
        if (error instanceof ApiError && error.status === 401) return;
        // No se sabe si la sesión sigue abierta: el guard vuelve a preguntar y muestra el fallo.
        this.current.set(undefined);
        void this.router.navigateByUrl(this.router.url, { onSameUrlNavigation: 'reload' });
      },
    });
  }

  private expire(): void {
    // Un 401 sin sesión previa es una visita sin identificar, no una sesión vencida.
    if (!this.current()) return;

    const returnUrl = this.router.url;
    this.clear('expired');
    // Esa página no necesita sesión, y salir de ella descartaría el enlace.
    if (returnUrl === '/activar') return;
    void this.router.navigate(['/login'], { queryParams: { returnUrl }, replaceUrl: true });
  }

  private clear(notice: SessionNotice): void {
    this.ended.next();
    this.current.set(null);
    this.organization.clear();
    this.lastNotice.set(notice);
  }
}
