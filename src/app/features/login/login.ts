import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { ApiError } from '../../core/api/api-error';
import { safeReturnUrl } from '../../core/session/return-url';
import { Session, SessionNotice } from '../../core/session/session';

const NOTICES: Record<SessionNotice, string> = {
  expired: 'Tu sesión venció. Inicia sesión para continuar.',
  closed: 'Cerraste sesión.',
  activated: 'Definiste tu contraseña. Inicia sesión para continuar.',
};

@Component({
  selector: 'app-login',
  templateUrl: './login.html',
})
export class Login {
  readonly returnUrl = input<string>();

  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly email = viewChild.required<ElementRef<HTMLInputElement>>('email');
  private readonly password = viewChild.required<ElementRef<HTMLInputElement>>('password');

  protected readonly pending = signal(false);
  protected readonly error = signal<ApiError | null>(null);
  protected readonly notice = computed(() => {
    const notice = this.session.notice();
    return notice ? NOTICES[notice] : null;
  });
  /** La referencia solo ayuda cuando el fallo es del servicio. */
  protected readonly reference = computed(() => {
    const error = this.error();
    return error && error.status >= 500 ? error.requestId : null;
  });

  constructor() {
    afterNextRender(() => this.email().nativeElement.focus());
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.pending()) return;

    this.pending.set(true);
    this.error.set(null);

    const password = this.password().nativeElement;
    this.session
      .login({ email: this.email().nativeElement.value.trim(), password: password.value })
      .subscribe({
        next: () =>
          void this.router.navigateByUrl(safeReturnUrl(this.returnUrl()), { replaceUrl: true }),
        error: (error: unknown) => {
          this.pending.set(false);
          password.value = '';
          password.focus();
          if (!(error instanceof ApiError)) throw error;
          this.error.set(error);
        },
      });
  }
}
