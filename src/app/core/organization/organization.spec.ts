import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, OnDestroy, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import denied from '../../../../contract/fixtures/error-organization-access-denied.json';
import meMultiple from '../../../../contract/fixtures/me-multiple-organizations.json';
import mePlatform from '../../../../contract/fixtures/me-platform-admin.json';
import meWithout from '../../../../contract/fixtures/me-without-memberships.json';
import { routes } from '../../app.routes';
import { ApiClient } from '../api/api-client';
import { ListMembershipsData, ListMembershipsResponses } from '../api/generated/types.gen';
import { provideApi } from '../api/provide-api';
import { APP_CONFIG } from '../config/app-config';

const [A, B] = meMultiple.value.data.memberships.map(({ organization }) => organization.id) as [
  string,
  string,
];
const KEY = 'sentinel.organization';
const destroyed = vi.fn();
let canLeave = true;

/** Página con estado propio, que consulta datos de la organización. */
@Component({
  template: `<h1>Datos</h1>
    <output>{{ data() }}</output>`,
})
class DataPage implements OnDestroy {
  readonly data = signal('');

  constructor() {
    inject(ApiClient)
      .get<ListMembershipsData, ListMembershipsResponses>('/memberships')
      .subscribe({
        next: () => this.data.set('datos recibidos'),
        error: () => undefined,
      });
  }

  ngOnDestroy(): void {
    destroyed();
  }
}

describe('organización activa', () => {
  let http: HttpTestingController;
  let router: Router;
  let harness: RouterTestingHarness;

  const page = () => harness.fixture.nativeElement as HTMLElement;
  const text = () => page().textContent;
  const settle = async () => {
    for (let turn = 0; turn < 3; turn++) {
      await new Promise((resolve) => setTimeout(resolve));
      harness.fixture.detectChanges();
    }
  };
  const start = async (url: string, me: object) => {
    void router.navigateByUrl(url);
    await settle();
    http.expectOne('/api/v1/me').flush(me);
    await settle();
  };
  const options = () => [...page().querySelectorAll<HTMLOptionElement>('.sidebar option')];
  const change = async (id: string) => {
    const select = page().querySelector<HTMLSelectElement>('.sidebar select');
    if (!select) throw new Error('No se muestra el selector');
    select.value = id;
    page()
      .querySelector('.sidebar form')
      ?.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
  };
  const pending = () => http.expectOne('/api/v1/memberships');
  const organizationOf = (request: ReturnType<typeof pending>) =>
    request.request.headers.get('X-Organization-Id');

  beforeAll(() => Promise.all([import('../layout/shell'), import('../../features/home/home')]));

  beforeEach(async () => {
    sessionStorage.clear();
    destroyed.mockClear();
    canLeave = true;
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
    const shell = routes.find((route) => route.path === '');
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            ...shell,
            children: [
              { path: '', pathMatch: 'full', component: DataPage },
              { path: 'detalle', component: DataPage, canDeactivate: [() => canLeave] },
            ],
          },
        ]),
        provideApi(),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api/v1' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  it('muestra solo las organizaciones del usuario', async () => {
    await start('/', meMultiple.value);

    expect(options().map((option) => option.textContent.trim())).toEqual([
      'Organización Demo A',
      'Organización Demo B',
    ]);
    expect(options().find((option) => option.selected)?.value).toBe(A);
    expect(organizationOf(pending())).toBe(A);
  });

  it('al cambiar crea de nuevo la página y descarta los datos anteriores', async () => {
    await start('/', meMultiple.value);
    pending().flush({ data: [], meta: {} });
    await settle();
    expect(text()).toContain('datos recibidos');

    await change(B);

    expect(destroyed).toHaveBeenCalledOnce();
    expect(text()).not.toContain('datos recibidos');
    expect(organizationOf(pending())).toBe(B);
    expect(text()).toContain('Ahora consultas Organización Demo B.');
    expect(sessionStorage.getItem(KEY)).toBe(B);
  });

  it('no muestra una respuesta tardía de la organización anterior', async () => {
    await start('/', meMultiple.value);
    const late = pending();

    await change(B);

    expect(late.cancelled).toBe(true);
    pending();
  });

  it('vuelve al inicio, porque el recurso puede no existir en la otra organización', async () => {
    await start('/detalle', meMultiple.value);
    pending();

    await change(B);

    expect(router.url).toBe('/');
    expect(
      http
        .match('/api/v1/memberships')
        .filter((r) => !r.cancelled)
        .map(organizationOf),
    ).toEqual([B]);
  });

  it('no cambia si la página no permite salir', async () => {
    await start('/detalle', meMultiple.value);
    canLeave = false;

    await change(B);

    expect(router.url).toBe('/detalle');
    expect(organizationOf(pending())).toBe(A);
    expect(sessionStorage.getItem(KEY)).toBe(A);
  });

  it.each([
    { stored: B, expected: B, name: 'recupera una selección guardada válida' },
    { stored: 'ajena', expected: A, name: 'descarta una selección guardada inválida' },
  ])('$name', async ({ stored, expected }) => {
    sessionStorage.setItem(KEY, stored);
    await start('/', meMultiple.value);

    expect(organizationOf(pending())).toBe(expected);
    expect(sessionStorage.getItem(KEY)).toBe(expected);
  });

  it('avisa si se pierde el acceso a la organización que se consultaba', async () => {
    await start('/', meMultiple.value);
    pending().flush(denied.value, { status: 403, statusText: 'x' });
    await settle();
    const { data } = meMultiple.value;
    http.expectOne('/api/v1/me').flush({ data: { ...data, memberships: [data.memberships[1]] } });
    await settle();

    expect(page().querySelector('[role=alert]')?.textContent.replace(/\s+/g, ' ').trim()).toBe(
      'Ya no tienes acceso a Organización Demo A. Ahora consultas Organización Demo B.',
    );
    expect(organizationOf(pending())).toBe(B);
  });

  it.each([
    { me: meWithout.value, message: 'Pide acceso' },
    { me: mePlatform.value, message: 'administra la plataforma' },
  ])('explica que no hay organizaciones: $message', async ({ me, message }) => {
    sessionStorage.setItem(KEY, A);
    await start('/', me);

    expect(page().querySelector('h1')?.textContent).toBe('No perteneces a ninguna organización');
    expect(text()).toContain(message);
    expect(page().querySelector('select')).toBeNull();
    expect(sessionStorage.getItem(KEY)).toBeNull();
    http.expectNone('/api/v1/memberships');
  });

  it('entra sin recargar cuando se concede acceso', async () => {
    await start('/', meWithout.value);
    const check = async (me: object) => {
      page().querySelector<HTMLButtonElement>('main button')?.click();
      await settle();
      http.expectOne('/api/v1/me').flush(me);
      await settle();
    };

    await check(meWithout.value);
    expect(text()).toContain('Todavía no tienes una membresía activa.');

    await check(meMultiple.value);
    expect(organizationOf(pending())).toBe(A);
  });
});
