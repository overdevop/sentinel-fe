import { Location } from '@angular/common';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import invalidToken from '../../../../contract/fixtures/error-activation-token-invalid.json';
import rateLimited from '../../../../contract/fixtures/error-rate-limited.json';
import unavailable from '../../../../contract/fixtures/error-service-unavailable.json';
import unauthenticated from '../../../../contract/fixtures/error-unauthenticated.json';
import validation from '../../../../contract/fixtures/error-validation-failed.json';
import me from '../../../../contract/fixtures/me-organization-admin.json';
import { routes } from '../../app.routes';
import { provideApi } from '../../core/api/provide-api';
import { APP_CONFIG } from '../../core/config/app-config';
import { ActivationToken } from '../../core/session/activation-token';

const TOKEN = 'token-ficticio';
const PASSWORD = 'clave-ficticia-de-ejemplo';

describe('definir la contraseña', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  const page = () => harness.fixture.nativeElement as HTMLElement;
  const heading = () => page().querySelector('h1')?.textContent;
  const settle = async () => {
    for (let turn = 0; turn < 3; turn++) {
      await new Promise((resolve) => setTimeout(resolve));
      harness.fixture.detectChanges();
    }
  };
  const visit = async (url: string) => {
    void TestBed.inject(Router).navigateByUrl(url);
    await settle();
  };
  const reply = async (url: string, body: object | null, status = 200) => {
    http.expectOne(url).flush(body, { status, statusText: 'x' });
    await settle();
  };
  const submit = async (password = PASSWORD, repeated = password) => {
    const inputs = page().querySelectorAll('input');
    inputs[0]!.value = password;
    inputs[1]!.value = repeated;
    page()
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
  };
  const click = async (label: string) => {
    [...page().querySelectorAll('button')].find((b) => b.textContent.includes(label))!.click();
    await settle();
  };
  const passwordFailure = (field: string, message: string) => ({
    error: { ...validation.value.error, details: { fields: { [field]: [message] } } },
  });

  beforeAll(() => Promise.all([import('./activation'), import('../login/login')]));

  beforeEach(async () => {
    sessionStorage.clear();
    document.cookie = 'XSRF-TOKEN=a; path=/';
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        provideApi(),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api/v1' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    http.verify();
    document.cookie = 'XSRF-TOKEN=; path=/; max-age=0';
  });

  it('retira el token de la dirección y no lo guarda ni lo muestra', async () => {
    await visit(`/activar#token=${TOKEN}`);

    expect(heading()).toBe('Definir contraseña');
    expect(TestBed.inject(Location).path(true)).toBe('/activar');
    expect(page().innerHTML).not.toContain(TOKEN);
    expect(JSON.stringify([{ ...localStorage }, { ...sessionStorage }])).not.toContain(TOKEN);
  });

  it('define la contraseña y lleva al inicio de sesión sin iniciarla', async () => {
    await visit(`/activar#token=${TOKEN}`);
    await submit();
    const request = http.expectOne('/auth/activate');
    expect(request.request.body).toEqual({ token: TOKEN, password: PASSWORD });
    request.flush(null, { status: 204, statusText: 'x' });
    await settle();
    await reply('/api/v1/me', unauthenticated.value, 401);

    expect(TestBed.inject(Router).url).toBe('/login');
    expect(page().querySelector('[role=status]')?.textContent).toContain(
      'Definiste tu contraseña.',
    );
    expect(TestBed.inject(ActivationToken).value()).toBeNull();
  });

  it('explica igual un enlace rechazado, sin token o mal formado', async () => {
    await visit(`/activar#token=${TOKEN}`);
    await submit();
    await reply('/auth/activate', invalidToken.value, 422);
    const rejected = page().textContent;
    expect(heading()).toBe('El enlace no es válido o venció');
    expect(document.activeElement).toBe(page().querySelector('h1'));

    await visit('/no-disponible');
    await visit('/activar');
    expect(page().textContent).toBe(rejected);

    await visit('/activar#token=demasiado-largo');
    await submit();
    await reply('/auth/activate', passwordFailure('token', 'No es válido.'), 422);
    expect(page().textContent).toBe(rejected);
  });

  it('muestra el problema de la contraseña junto al campo y conserva el enlace', async () => {
    await visit(`/activar#token=${TOKEN}`);
    await submit();
    await reply('/auth/activate', passwordFailure('password', 'Es demasiado común.'), 422);

    const input = page().querySelector<HTMLInputElement>('#password')!;
    expect(page().querySelector('#error-password')?.textContent.trim()).toBe('Es demasiado común.');
    expect(input.getAttribute('aria-describedby')).toContain('error-password');
    expect([input.value, input.getAttribute('aria-invalid')]).toEqual(['', 'true']);
    expect(document.activeElement).toBe(input);

    await submit();
    expect(http.expectOne('/auth/activate').request.body).toMatchObject({ token: TOKEN });
  });

  it('no envía contraseñas distintas', async () => {
    await visit(`/activar#token=${TOKEN}`);
    await submit(PASSWORD, 'otra');

    expect(page().querySelector('#error-repeated')?.textContent).toContain('no coinciden');
    expect(document.activeElement?.id).toBe('repeated');
  });

  it('no envía dos veces el formulario', async () => {
    await visit(`/activar#token=${TOKEN}`);
    await submit();
    await submit();

    await reply('/auth/activate', invalidToken.value, 422);
  });

  it('conserva el enlace si hay demasiados intentos o falla el servicio', async () => {
    await visit(`/activar#token=${TOKEN}`);
    await submit();
    await reply('/auth/activate', rateLimited.value, 429);
    expect(page().textContent).toContain(rateLimited.value.error.message);
    expect(page().textContent).not.toContain('Referencia');

    await submit();
    await reply('/auth/activate', unavailable.value, 503);
    expect(page().textContent).toContain('Referencia: req-ejemplo-0001');
    expect(heading()).toBe('Definir contraseña');
  });

  it('acepta otro enlace con la página ya abierta', async () => {
    await visit(`/activar#token=${TOKEN}`);
    await submit();
    await reply('/auth/activate', invalidToken.value, 422);

    await visit('/activar#token=otro-token');
    expect(heading()).toBe('Definir contraseña');
    expect(TestBed.inject(Location).path(true)).toBe('/activar');
    await submit();
    expect(http.expectOne('/auth/activate').request.body).toMatchObject({ token: 'otro-token' });
  });

  it.each([
    { result: 'aceptado', body: null, status: 204 },
    { result: 'rechazado', body: invalidToken.value, status: 422 },
  ])('no descarta el enlace nuevo si el anterior es $result después', async ({ body, status }) => {
    await visit(`/activar#token=${TOKEN}`);
    await submit();
    await visit('/activar#token=otro-token');
    await reply('/auth/activate', body, status);

    expect(heading()).toBe('Definir contraseña');
    expect(TestBed.inject(Router).url).toBe('/activar');
    await submit();
    expect(http.expectOne('/auth/activate').request.body).toMatchObject({ token: 'otro-token' });
  });

  it('no abandona un enlace nuevo abierto mientras se comprueba la sesión', async () => {
    await visit(`/activar#token=${TOKEN}`);
    await submit();
    await reply('/auth/activate', null, 204);
    await visit('/activar#token=otro-token');
    await reply('/api/v1/me', unauthenticated.value, 401);

    expect(TestBed.inject(Router).url).toBe('/activar');
    expect(heading()).toBe('Definir contraseña');
  });

  it('no muestra en un enlace los errores del anterior', async () => {
    await visit(`/activar#token=${TOKEN}`);
    await submit();
    await reply('/auth/activate', passwordFailure('password', 'Es demasiado común.'), 422);
    await visit('/activar#token=otro-token');

    expect(page().textContent).not.toContain('Es demasiado común.');
  });

  it('avisa si hay otra sesión abierta y permite cerrarla', async () => {
    await visit(`/activar#token=${TOKEN}`);
    await submit();
    await reply('/auth/activate', null, 204);
    await reply('/api/v1/me', me.value);

    expect(heading()).toBe('Contraseña definida');
    expect(page().textContent).toContain(me.value.data.name);

    await click('Cerrar esa sesión');
    await reply('/auth/logout', unavailable.value, 503);
    expect(page().textContent).toContain('No se pudo cerrar la sesión.');

    await click('Cerrar esa sesión');
    await reply('/auth/logout', null, 204);
    expect(TestBed.inject(Router).url).toBe('/login');
  });

  describe('al cerrar la otra sesión', () => {
    beforeEach(async () => {
      await visit(`/activar#token=${TOKEN}`);
      await submit();
      await reply('/auth/activate', null, 204);
      await reply('/api/v1/me', me.value);
      await click('Cerrar esa sesión');
    });

    it.each([
      { result: 'se cierra', body: null, status: 204 },
      { result: 'ya había vencido', body: unauthenticated.value, status: 401 },
    ])('lleva al inicio de sesión si $result', async ({ body, status }) => {
      await reply('/auth/logout', body, status);

      expect(TestBed.inject(Router).url).toBe('/login');
      expect(page().textContent).toContain('Definiste tu contraseña.');
    });

    it.each([
      { result: 'se cierra', body: null, status: 204 },
      { result: 'ya había vencido', body: unauthenticated.value, status: 401 },
      { result: 'no se puede cerrar', body: unavailable.value, status: 503 },
    ])('conserva un enlace nuevo si después $result', async ({ body, status }) => {
      await visit('/activar#token=otro-token');
      await reply('/auth/logout', body, status);

      expect(TestBed.inject(Router).url).toBe('/activar');
      expect(heading()).toBe('Definir contraseña');
      expect(page().textContent).not.toContain('Referencia');
      await submit();
      expect(http.expectOne('/auth/activate').request.body).toMatchObject({ token: 'otro-token' });
    });
  });

  it('olvida el token al salir de la página', async () => {
    await visit(`/activar#token=${TOKEN}`);
    await visit('/no-disponible');

    expect(TestBed.inject(ActivationToken).value()).toBeNull();
  });
});
