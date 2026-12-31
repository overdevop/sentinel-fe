import { Location } from '@angular/common';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import invalidCredentials from '../../../../contract/fixtures/error-invalid-credentials.json';
import unavailable from '../../../../contract/fixtures/error-service-unavailable.json';
import unauthenticated from '../../../../contract/fixtures/error-unauthenticated.json';
import me from '../../../../contract/fixtures/me-organization-admin.json';
import { routes } from '../../app.routes';
import { ApiClient } from '../api/api-client';
import { ListMembershipsData, ListMembershipsResponses } from '../api/generated/types.gen';
import { provideApi } from '../api/provide-api';
import { APP_CONFIG } from '../config/app-config';
import { ActiveOrganization } from '../organization/active-organization';
import { safeReturnUrl } from './return-url';

@Component({ template: '<h1>Privada</h1>' })
class PrivatePage {}

describe('sesión', () => {
  let http: HttpTestingController;
  let router: Router;
  let harness: RouterTestingHarness;

  const page = () => harness.fixture.nativeElement as HTMLElement;
  const text = () => page().textContent;
  const settle = async () => {
    // No se usa whenStable: esperaría a la navegación, que a su vez espera la respuesta de la API.
    for (let turn = 0; turn < 3; turn++) {
      await new Promise((resolve) => setTimeout(resolve));
      harness.fixture.detectChanges();
    }
  };
  const reply = async (url: string, body: object | null, status = 200) => {
    http.expectOne(url).flush(body, { status, statusText: 'x' });
    await settle();
  };
  /** Navega sin esperar, porque el guard queda pendiente de la API. */
  const visit = async (url: string) => {
    void router.navigateByUrl(url);
    await settle();
  };
  const click = async (label: string) => {
    const button = [...page().querySelectorAll('button')].find((b) =>
      b.textContent.includes(label),
    );
    if (!button) throw new Error(`No existe el botón ${label}`);
    button.click();
    await settle();
  };
  const submit = async () => {
    const [email, password] = page().querySelectorAll('input');
    if (!email || !password) throw new Error('No se muestra el formulario');
    email.value = ' admin.a@example.com ';
    password.value = 'clave-ficticia-de-ejemplo';
    page()
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
  };

  // Las páginas se cargan bajo demanda: tenerlas listas evita depender de cuánto tarde la primera carga.
  beforeAll(() =>
    Promise.all([
      import('../../features/login/login'),
      import('../../features/unavailable/unavailable'),
      import('../../features/home/home'),
      import('../layout/shell'),
    ]),
  );

  beforeEach(async () => {
    sessionStorage.clear();
    document.cookie = 'XSRF-TOKEN=a; path=/';
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
    const [login, unavailablePage, shell] = ['login', 'no-disponible', ''].map((path) =>
      routes.find((route) => route.path === path),
    );
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [
            login!,
            unavailablePage!,
            {
              ...shell!,
              children: [{ path: 'privada', component: PrivatePage }, ...shell!.children!],
            },
          ],
          withComponentInputBinding(),
        ),
        provideApi(),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api/v1' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    http.verify();
    document.cookie = 'XSRF-TOKEN=; path=/; max-age=0';
  });

  const visitAuthenticated = async (url: string) => {
    await visit(url);
    await reply('/api/v1/me', me.value);
  };

  it('pide iniciar sesión y vuelve a la ruta solicitada', async () => {
    await visit('/privada?filtro=1');
    await reply('/api/v1/me', unauthenticated.value, 401);
    expect(router.url).toBe('/login?returnUrl=%2Fprivada%3Ffiltro%3D1');
    expect(text()).not.toContain('venció');

    await submit();
    const login = http.expectOne('/auth/login');
    expect(login.request.body).toEqual({
      email: 'admin.a@example.com',
      password: 'clave-ficticia-de-ejemplo',
    });
    login.flush(null, { status: 204, statusText: 'x' });
    await settle();
    await reply('/api/v1/me', me.value);

    expect(router.url).toBe('/privada?filtro=1');
    expect(text()).toContain('Admin Demo');
  });

  it('muestra el mismo error genérico de la API y borra la contraseña', async () => {
    await visit('/login');
    await reply('/api/v1/me', unauthenticated.value, 401);
    await submit();
    await reply('/auth/login', invalidCredentials.value, 422);

    expect(page().querySelector('[role=alert]')?.textContent.trim()).toBe(
      'El correo o la contraseña no son correctos.',
    );
    expect(page().querySelector<HTMLInputElement>('#password')?.value).toBe('');
    expect(page().querySelector<HTMLButtonElement>('button')?.disabled).toBe(false);
  });

  it('muestra la referencia solo si falla el servicio', async () => {
    await visit('/login');
    await reply('/api/v1/me', unauthenticated.value, 401);
    await submit();
    await reply('/auth/login', unavailable.value, 503);

    expect(text()).toContain('Referencia: req-ejemplo-0001');
  });

  it('no envía dos veces el formulario', async () => {
    await visit('/login');
    await reply('/api/v1/me', unauthenticated.value, 401);
    await submit();
    await submit();

    await reply('/auth/login', invalidCredentials.value, 422);
  });

  it('no muestra el inicio de sesión a quien ya la inició', async () => {
    await visitAuthenticated('/login?returnUrl=%2Fprivada');

    expect(router.url).toBe('/privada');
  });

  it('cierra la sesión y no permite volver con el botón atrás', async () => {
    await visitAuthenticated('/');
    await visit('/privada');

    await click('Cerrar sesión');
    await reply('/auth/logout', null, 204);
    expect(router.url).toBe('/login');
    expect(text()).toContain('Cerraste sesión.');
    expect(TestBed.inject(ActiveOrganization).id()).toBeNull();

    TestBed.inject(Location).back();
    await settle();
    expect(router.url).toContain('/login');
    expect(text()).not.toContain('Admin Demo');
  });

  it('mantiene la sesión si la API no confirma el cierre', async () => {
    await visitAuthenticated('/privada');
    await click('Cerrar sesión');
    await reply('/auth/logout', unavailable.value, 503);

    expect(router.url).toBe('/privada');
    expect(text()).toContain('No se pudo cerrar la sesión');
  });

  it.each(['otra solicitud', 'el propio cierre'])(
    'avisa que la sesión venció si lo indica %s',
    async (origin) => {
      await visitAuthenticated('/privada');

      if (origin === 'el propio cierre') {
        await click('Cerrar sesión');
        await reply('/auth/logout', unauthenticated.value, 401);
      } else {
        TestBed.inject(ApiClient)
          .get<ListMembershipsData, ListMembershipsResponses>('/memberships')
          .subscribe({ error: () => undefined });
        await reply('/api/v1/memberships', unauthenticated.value, 401);
      }

      expect(router.url).toBe('/login?returnUrl=%2Fprivada');
      expect(text()).toContain('Tu sesión venció');
      expect(text()).not.toContain('Admin Demo');
    },
  );

  describe('si el navegador restaura la página', () => {
    const restore = async () => {
      await visitAuthenticated('/privada');
      window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
      await settle();
    };

    it('avisa que la sesión venció y descarta la organización', async () => {
      await restore();
      await reply('/api/v1/me', unauthenticated.value, 401);

      expect(router.url).toBe('/login?returnUrl=%2Fprivada');
      expect(text()).toContain('Tu sesión venció');
      expect(text()).not.toContain('Admin Demo');
      expect(TestBed.inject(ActiveOrganization).id()).toBeNull();
    });

    it('continúa si la sesión sigue abierta', async () => {
      await restore();
      await reply('/api/v1/me', me.value);

      expect(router.url).toBe('/privada');
      expect(TestBed.inject(ActiveOrganization).id()).toBe(
        me.value.data.memberships[0]?.organization.id,
      );
    });

    it('descarta la organización si ahora la sesión es de otra persona', async () => {
      await restore();
      await reply('/api/v1/me', {
        data: { ...me.value.data, id: 'otra', name: 'Otra Demo', memberships: [] },
      });

      expect(text()).toContain('Otra Demo');
      expect(TestBed.inject(ActiveOrganization).id()).toBeNull();
    });

    it('no recupera la sesión si se cierra antes de recibir la respuesta', async () => {
      await restore();
      const pending = http.expectOne('/api/v1/me');
      await click('Cerrar sesión');
      await reply('/auth/logout', null, 204);
      if (!pending.cancelled) pending.flush(me.value);
      await settle();

      expect(text()).toContain('Cerraste sesión.');
      await visit('/privada');
      expect(router.url).toBe('/login?returnUrl=%2Fprivada');
      expect(text()).not.toContain('Admin Demo');
    });

    it('no conserva la página si no se puede comprobar la sesión', async () => {
      await restore();
      await reply('/api/v1/me', unavailable.value, 503);
      await reply('/api/v1/me', unavailable.value, 503);

      expect(text()).toContain('SENTINEL no está disponible');
      expect(text()).not.toContain('Admin Demo');
    });
  });

  it('no reutiliza respuestas guardadas por el navegador', async () => {
    void router.navigateByUrl('/privada');
    await settle();
    const request = http.expectOne('/api/v1/me');
    expect(request.request.cache).toBe('no-store');
    request.flush(me.value);
    await settle();
  });

  it('no trata un fallo del servicio como una sesión cerrada', async () => {
    await visit('/privada');
    await reply('/api/v1/me', unavailable.value, 503);
    expect(text()).toContain('SENTINEL no está disponible');

    await click('Reintentar');
    await reply('/api/v1/me', me.value);
    expect(text()).toContain('Privada');
  });
});

describe('safeReturnUrl', () => {
  it.each([
    ['/repositorios?q=a#b', '/repositorios?q=a#b'],
    ['/loginos', '/loginos'],
    [undefined, '/'],
    ['', '/'],
    ['https://otro.example.com', '/'],
    ['//otro.example.com', '/'],
    ['/\\otro.example.com', '/'],
    ['/\t/otro.example.com', '/'],
    ['javascript:alert(1)', '/'],
    ['/login?returnUrl=/a', '/'],
  ])('%s → %s', (value, expected) => {
    expect(safeReturnUrl(value)).toBe(expected);
  });
});
