import { HttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Observable } from 'rxjs';
import forbidden from '../../../../contract/fixtures/error-forbidden.json';
import csrfMismatch from '../../../../contract/fixtures/error-csrf-token-mismatch.json';
import invalidCredentials from '../../../../contract/fixtures/error-invalid-credentials.json';
import notFound from '../../../../contract/fixtures/error-not-found.json';
import rateLimited from '../../../../contract/fixtures/error-rate-limited.json';
import unavailable from '../../../../contract/fixtures/error-service-unavailable.json';
import unauthenticated from '../../../../contract/fixtures/error-unauthenticated.json';
import validationFailed from '../../../../contract/fixtures/error-validation-failed.json';
import me from '../../../../contract/fixtures/me-organization-admin.json';
import { APP_CONFIG } from '../config/app-config';
import { ActiveOrganization } from '../organization/active-organization';
import { SessionEvents } from '../session/session-events';
import { ApiClient } from './api-client';
import { ApiError } from './api-error';
import {
  GetMeData,
  GetMeResponses,
  ListMembershipsData,
  ListMembershipsResponses,
  LoginData,
  LoginResponses,
  UpdateMembershipData,
  UpdateMembershipResponses,
} from './generated/types.gen';
import { provideApi } from './provide-api';

const CSRF_URL = '/sanctum/csrf-cookie';

const selectOrganization = (id: string) =>
  TestBed.inject(ActiveOrganization).update([
    { id: `m-${id}`, organization: { id, name: id }, role: 'observer', permissions: [] },
  ]);

describe('ApiClient', () => {
  let api: ApiClient;
  let http: HttpTestingController;

  const getMe = () => api.get<GetMeData, GetMeResponses>('/me');
  const login = () =>
    api.post<LoginData, LoginResponses>('/auth/login', {
      body: { email: 'persona@example.com', password: 'clave-ficticia-de-ejemplo' },
    });

  const setToken = (value: string) => (document.cookie = `XSRF-TOKEN=${value}; path=/`);
  const clearToken = () => (document.cookie = 'XSRF-TOKEN=; path=/; max-age=0');

  const captureError = (request: Observable<unknown>): { error?: unknown } => {
    const result: { error?: unknown } = {};
    request.subscribe({ error: (error: unknown) => (result.error = error) });
    return result;
  };

  beforeEach(() => {
    sessionStorage.clear();
    clearToken();
    TestBed.configureTestingModule({
      providers: [
        provideApi(),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api/v1' } },
      ],
    });
    api = TestBed.inject(ApiClient);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    clearToken();
  });

  describe('solicitudes', () => {
    it('devuelve la respuesta del contrato', () => {
      let name: string | undefined;
      getMe().subscribe((response) => (name = response.data.name));
      http.expectOne('/api/v1/me').flush(me.value);

      expect(name).toBe('Admin Demo');
    });

    it('codifica la ruta y omite los filtros sin valor', () => {
      setToken('a');
      api
        .patch<UpdateMembershipData, UpdateMembershipResponses>('/memberships/{membershipId}', {
          path: { membershipId: 'a/b' },
          body: { role: 'developer' },
        })
        .subscribe();
      http.expectOne('/api/v1/memberships/a%2Fb').flush({});

      api
        .get<ListMembershipsData, ListMembershipsResponses>('/memberships', {
          query: { limit: 10, q: undefined },
        })
        .subscribe();
      http.expectOne('/api/v1/memberships?limit=10').flush({});
    });

    it.each(['', '.', '..'])('rechaza "%s" como parámetro de ruta', (membershipId) => {
      expect(() =>
        api.patch<UpdateMembershipData, UpdateMembershipResponses>('/memberships/{membershipId}', {
          path: { membershipId },
          body: {},
        }),
      ).toThrow(TypeError);
    });
  });

  describe('errores', () => {
    it.each([
      [401, unauthenticated],
      [403, forbidden],
      [404, notFound],
      [422, validationFailed],
      [429, rateLimited],
      [503, unavailable],
    ])('convierte un %i y conserva el requestId', (status, fixture) => {
      const result = captureError(getMe());
      http.expectOne('/api/v1/me').flush(fixture.value, { status, statusText: 'Error' });

      expect(result.error).toBeInstanceOf(ApiError);
      expect(result.error).toMatchObject({ status, ...fixture.value.error });
    });

    it('expone los mensajes de cada campo', () => {
      const result = captureError(getMe());
      http.expectOne('/api/v1/me').flush(validationFailed.value, { status: 422, statusText: '' });

      const error = result.error as ApiError;
      expect(error.fieldErrors('email')).toEqual(['El correo no es válido.']);
      expect(error.fieldErrors('otro')).toEqual([]);
      expect(error.fieldErrors('constructor')).toEqual([]);
    });

    it('distingue un fallo de red', () => {
      const result = captureError(getMe());
      http.expectOne('/api/v1/me').error(new ProgressEvent('error'));

      expect(result.error).toMatchObject({ status: 0, code: 'NETWORK_ERROR', requestId: null });
    });

    it('no muestra el contenido de una respuesta ajena al contrato', () => {
      const result = captureError(getMe());
      http
        .expectOne('/api/v1/me')
        .flush('<h1>nginx interno</h1>', { status: 502, statusText: 'Bad Gateway' });

      expect(result.error).toMatchObject({ status: 502, code: 'UNEXPECTED_RESPONSE' });
      expect((result.error as ApiError).message).not.toContain('nginx');
    });

    it('avisa una vez que la sesión no es válida, y solo con un 401', () => {
      let notices = 0;
      TestBed.inject(SessionEvents).unauthenticated$.subscribe(() => notices++);

      captureError(getMe());
      http.expectOne('/api/v1/me').flush(forbidden.value, { status: 403, statusText: '' });
      expect(notices).toBe(0);

      captureError(getMe());
      http.expectOne('/api/v1/me').flush(unauthenticated.value, { status: 401, statusText: '' });
      expect(notices).toBe(1);
    });
  });

  describe('CSRF', () => {
    it('obtiene el token antes de la primera escritura', () => {
      login().subscribe();
      http.expectNone('/auth/login');
      setToken('a%3D');
      http.expectOne(CSRF_URL).flush(null, { status: 204, statusText: '' });

      const request = http.expectOne('/auth/login');
      expect(request.request.headers.get('X-XSRF-TOKEN')).toBe('a=');
      request.flush(null, { status: 204, statusText: '' });
    });

    it('renueva un token vencido y repite la solicitud', () => {
      setToken('viejo');
      let completed = false;
      login().subscribe({ complete: () => (completed = true) });
      http.expectOne('/auth/login').flush(csrfMismatch.value, { status: 419, statusText: '' });
      setToken('nuevo');
      http.expectOne(CSRF_URL).flush(null, { status: 204, statusText: '' });

      const retry = http.expectOne('/auth/login');
      expect(retry.request.headers.get('X-XSRF-TOKEN')).toBe('nuevo');
      retry.flush(null, { status: 204, statusText: '' });
      expect(completed).toBe(true);
    });

    it('también renueva el token si venció justo después de obtenerlo', () => {
      let completed = false;
      login().subscribe({ complete: () => (completed = true) });
      setToken('primero');
      http.expectOne(CSRF_URL).flush(null, { status: 204, statusText: '' });
      http.expectOne('/auth/login').flush(csrfMismatch.value, { status: 419, statusText: '' });
      setToken('segundo');
      http.expectOne(CSRF_URL).flush(null, { status: 204, statusText: '' });

      const retry = http.expectOne('/auth/login');
      expect(retry.request.headers.get('X-XSRF-TOKEN')).toBe('segundo');
      retry.flush(null, { status: 204, statusText: '' });
      expect(completed).toBe(true);
    });

    it('no envía la escritura si no puede obtener el token', () => {
      const result = captureError(login());
      http.expectOne(CSRF_URL).flush(unavailable.value, { status: 503, statusText: '' });
      http.expectNone('/auth/login');

      expect(result.error).toMatchObject({ status: 503 });
    });

    it('reintenta una sola vez', () => {
      setToken('viejo');
      const result = captureError(login());
      http.expectOne('/auth/login').flush(csrfMismatch.value, { status: 419, statusText: '' });
      http.expectOne(CSRF_URL).flush(null, { status: 204, statusText: '' });
      http.expectOne('/auth/login').flush(csrfMismatch.value, { status: 419, statusText: '' });

      expect(result.error).toMatchObject({ status: 419, code: 'CSRF_TOKEN_MISMATCH' });
    });

    it('no repite la solicitud ante otros errores', () => {
      setToken('a');
      const result = captureError(login());
      http
        .expectOne('/auth/login')
        .flush(invalidCredentials.value, { status: 422, statusText: '' });

      expect(result.error).toMatchObject({ code: 'INVALID_CREDENTIALS' });
    });

    it('no envía el token ni la organización a otro origen', () => {
      setToken('a');
      selectOrganization('org-1');
      TestBed.inject(HttpClient).post('https://otro.example.com/api/v1/x', {}).subscribe();

      const { headers } = http.expectOne('https://otro.example.com/api/v1/x').request;
      expect(headers.keys()).toEqual([]);
    });
  });

  describe('organización activa', () => {
    it('descarta las lecturas pendientes al cambiar, pero no las escrituras', () => {
      setToken('a');
      selectOrganization('org-1');
      const received = vi.fn();
      const url = '/memberships';
      api.get<ListMembershipsData, ListMembershipsResponses>(url).subscribe(received);
      TestBed.inject(HttpClient).post('/api/v1/x', {}).subscribe();

      selectOrganization('org-2');

      expect(http.expectOne('/api/v1/memberships').cancelled).toBe(true);
      expect(http.expectOne('/api/v1/x').cancelled).toBe(false);
      expect(received).not.toHaveBeenCalled();
    });

    it('se envía solo en las rutas que dependen de ella', () => {
      setToken('a');
      selectOrganization('org-1');

      api.get<ListMembershipsData, ListMembershipsResponses>('/memberships').subscribe();
      getMe().subscribe();
      login().subscribe();

      const header = (url: string) => http.expectOne(url).request.headers.get('X-Organization-Id');
      expect(header('/api/v1/memberships')).toBe('org-1');
      expect(header('/api/v1/me')).toBeNull();
      expect(header('/auth/login')).toBeNull();
    });
  });

  it('solo guarda en el navegador el identificador de la organización', () => {
    selectOrganization('org-1');
    getMe().subscribe();
    http.expectOne('/api/v1/me').flush(me.value);

    expect({ ...localStorage }).toEqual({});
    expect({ ...sessionStorage }).toEqual({ 'sentinel.organization': 'org-1' });
  });
});
