import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ApiClient } from '../../core/api/api-client';
import { ApiError } from '../../core/api/api-error';
import { ActivateAccountData, ActivateAccountResponses } from '../../core/api/generated/types.gen';
import { ActivationToken } from '../../core/session/activation-token';
import { Session } from '../../core/session/session';

type Step = 'form' | 'invalid' | 'saved';

const HEADINGS: Record<Step, string> = {
  form: 'Definir contraseña',
  invalid: 'El enlace no es válido o venció',
  saved: 'Contraseña definida',
};

/** Define la contraseña con un enlace de un solo uso. No inicia sesión. */
@Component({
  selector: 'app-activation',
  imports: [RouterLink],
  templateUrl: './activation.html',
})
export class Activation {
  private readonly api = inject(ApiClient);
  private readonly session = inject(Session);
  private readonly token = inject(ActivationToken);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');
  private readonly password = viewChild<ElementRef<HTMLInputElement>>('password');
  private readonly repeated = viewChild<ElementRef<HTMLInputElement>>('repeated');

  /** Un enlace nuevo vuelve a mostrar el formulario. */
  protected readonly step = linkedSignal<Step>(() => (this.token.value() ? 'form' : 'invalid'));
  protected readonly heading = computed(() => HEADINGS[this.step()]);
  protected readonly pending = signal(false);
  // Los errores de un enlace no corresponden al siguiente.
  protected readonly passwordErrors = linkedSignal<string | null, readonly string[]>({
    source: this.token.value,
    computation: () => [],
  });
  protected readonly mismatch = linkedSignal({
    source: this.token.value,
    computation: () => false,
  });
  protected readonly error = linkedSignal<string | null, ApiError | null>({
    source: this.token.value,
    computation: () => null,
  });
  /** La referencia solo ayuda cuando el fallo es del servicio. */
  protected readonly reference = computed(() => {
    const error = this.error();
    return error && error.status >= 500 ? error.requestId : null;
  });
  /** Persona con otra sesión abierta en este navegador. */
  protected readonly otherUser = signal<string | null>(null);

  constructor() {
    this.destroyRef.onDestroy(() => this.token.clear());
  }

  protected submit(event: Event): void {
    event.preventDefault();
    const token = this.token.value();
    const password = this.password()?.nativeElement;
    const repeated = this.repeated()?.nativeElement;
    if (this.pending() || !token || !password || !repeated) return;

    this.error.set(null);
    this.passwordErrors.set([]);
    this.mismatch.set(password.value !== repeated.value);
    if (this.mismatch()) {
      repeated.focus();
      return;
    }

    this.pending.set(true);
    this.api
      .post<ActivateAccountData, ActivateAccountResponses>('/auth/activate', {
        body: { token, password: password.value },
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.pending.set(false);
          if (this.token.value() !== token) return;
          this.otherUser.set(null);
          this.show('saved');
          this.continueToLogin();
        },
        error: (error: unknown) => {
          this.pending.set(false);
          // Mientras tanto se abrió otro enlace: esta respuesta no debe descartarlo.
          if (this.token.value() !== token) return;
          password.value = '';
          repeated.value = '';
          if (!(error instanceof ApiError)) throw error;
          this.reject(error, password);
        },
      });
  }

  protected closeOtherSession(): void {
    if (this.pending()) return;

    this.pending.set(true);
    this.error.set(null);
    this.session
      .close()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.pending.set(false);
          this.requestLogin();
        },
        error: (error: unknown) => {
          this.pending.set(false);
          if (!(error instanceof ApiError)) throw error;
          // Con un 401, la otra sesión ya había terminado.
          if (error.status === 401) this.requestLogin();
          // El aviso no corresponde a un enlace abierto mientras tanto.
          else if (this.step() === 'saved') this.error.set(error);
        },
      });
  }

  private reject(error: ApiError, password: HTMLInputElement): void {
    if (error.code === 'ACTIVATION_TOKEN_INVALID' || error.fieldErrors('token').length > 0) {
      this.show('invalid');
      return;
    }

    const messages = error.fieldErrors('password');
    if (messages.length > 0) this.passwordErrors.set(messages);
    else this.error.set(error);
    password.focus();
  }

  /** Con otra sesión abierta, el inicio de sesión redirigiría a ella y parecería la cuenta recién activada. */
  private continueToLogin(): void {
    this.session
      .ensureLoaded()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (user) => (user ? this.otherUser.set(user.name) : this.requestLogin()),
        // El inicio de sesión vuelve a preguntar e informa el fallo.
        error: () => this.requestLogin(),
      });
  }

  private requestLogin(): void {
    // Si ya se abrió otro enlace, la persona sigue en este formulario.
    if (this.step() === 'saved') this.session.requestLoginAfterActivation();
  }

  /** El formulario desaparece: el foco pasa al título, que explica lo que ocurrió. */
  private show(step: Step): void {
    this.token.clear();
    this.step.set(step);
    afterNextRender(() => this.title().nativeElement.focus(), { injector: this.injector });
  }
}
