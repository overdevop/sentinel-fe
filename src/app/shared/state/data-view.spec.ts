import { HttpErrorResponse } from '@angular/common/http';
import { Component, ErrorHandler, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import forbidden from '../../../../contract/fixtures/error-forbidden.json';
import unavailable from '../../../../contract/fixtures/error-service-unavailable.json';
import { ApiError } from '../../core/api/api-error';
import { Freshness } from '../../core/api/generated/types.gen';
import { DataView } from './data-view';

const SYNC = '2026-12-28T16:00:00Z';
const freshness = (state: Freshness['state'], lastSuccessfulSyncAt: string | null = SYNC) => ({
  state,
  lastSuccessfulSyncAt,
  observedAt: SYNC,
});
const apiError = (status: number, error: unknown) =>
  ApiError.from(new HttpErrorResponse({ status, error }));

@Component({
  imports: [DataView],
  template: `
    <app-data-view
      [data]="items"
      [empty]="items.hasValue() && items.value().length === 0"
      [freshness]="freshness()"
      emptyTitle="No hay proyectos"
      emptyText="Crea el primero."
    >
      <ng-template>
        <ul>
          @for (item of items.value(); track item) {
            <li>{{ item }}</li>
          }
        </ul>
      </ng-template>
    </app-data-view>
  `,
})
class Page {
  response = new Subject<string[]>();
  readonly freshness = signal<Freshness | null>(null);
  readonly items = rxResource({ stream: () => (this.response = new Subject<string[]>()) });
}

describe('DataView', () => {
  let fixture: ComponentFixture<Page>;
  let page: HTMLElement;
  const handleError = vi.fn();

  const text = (selector: string) =>
    page.querySelector(selector)?.textContent.replace(/\s+/g, ' ').trim() ?? null;
  const kind = () => page.querySelector('app-state-message')?.className ?? null;
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  };
  const respond = async (items: string[]) => {
    fixture.componentInstance.response.next(items);
    await settle();
  };
  const fail = async (error: unknown) => {
    fixture.componentInstance.response.error(error);
    await settle();
  };

  beforeEach(async () => {
    handleError.mockClear();
    TestBed.configureTestingModule({
      providers: [{ provide: ErrorHandler, useValue: { handleError } }],
    });
    fixture = TestBed.createComponent(Page);
    page = fixture.nativeElement as HTMLElement;
    document.body.append(page);
    fixture.detectChanges();
    await settle();
  });

  it('anuncia la carga y su final en la misma región', async () => {
    const region = page.querySelector('[role=status]');
    expect(kind()).toBe('loading');
    expect(text('[role=status]')).toBe('Cargando…');
    expect(page.querySelector('[aria-busy=true]')).not.toBeNull();
    expect(page.querySelector('ul')).toBeNull();

    await respond(['Uno']);
    expect(page.querySelector('[role=status]')).toBe(region);
    expect(text('[role=status]')).toBe('Datos cargados.');
    expect(text('ul')).toBe('Uno');
    expect(page.querySelector('[aria-busy=true]')).toBeNull();
  });

  it('explica que no hay datos', async () => {
    await respond([]);
    expect(kind()).toBe('empty');
    expect(text('[role=status] .title')).toBe('No hay proyectos');
    expect(text('[role=status]')).toContain('Crea el primero.');
    expect(page.querySelector('ul')).toBeNull();
    expect(text('button')).toBeNull();
  });

  it('nunca muestra un error como una lista vacía, y permite reintentar', async () => {
    const region = page.querySelector('[role=alert]');
    await fail(apiError(503, unavailable.value));

    expect(page.querySelector('[role=alert]')).toBe(region);
    expect(kind()).toBe('error');
    expect(text('[role=alert]')).toContain('No se pudieron cargar los datos');
    expect(text('[role=alert]')).toContain(unavailable.value.error.requestId);
    expect(page.textContent).not.toContain('No hay proyectos');
    expect(page.querySelector('ul')).toBeNull();
    expect(handleError).not.toHaveBeenCalled();

    page.querySelector('button')?.click();
    await settle();
    expect(kind()).toBe('loading');
    expect(page.contains(document.activeElement)).toBe(true);

    await respond(['Uno']);
    expect(text('ul')).toBe('Uno');
    expect(text('[role=alert]')).toBe('');
  });

  it('retira los datos anteriores si falla una actualización', async () => {
    await respond(['Uno']);
    fixture.componentInstance.items.reload();
    await settle();
    expect(text('ul')).toBe('Uno');
    expect(page.querySelector('[aria-busy=true]')).not.toBeNull();

    await fail(apiError(0, null));
    expect(kind()).toBe('error');
    expect(page.querySelector('ul')).toBeNull();
  });

  it('distingue la falta de permiso de un error', async () => {
    await fail(apiError(403, forbidden.value));
    expect(kind()).toBe('denied');
    expect(text('[role=alert]')).toContain('No tienes permiso');
    expect(text('button')).toBeNull();
  });

  it('informa los defectos de la aplicación sin mostrar su detalle', async () => {
    const error = new TypeError('detalle interno');
    await fail(error);
    expect(kind()).toBe('error');
    expect(page.textContent).not.toContain('detalle interno');
    expect(handleError).toHaveBeenCalledExactlyOnceWith(error);
  });

  it.each([
    ['never_synced', 'never', 'Nunca sincronizado'],
    ['syncing', 'loading', 'Sincronizando'],
    ['stale', 'stale', 'Datos desactualizados'],
    ['partial', 'partial', 'Datos parciales'],
    ['forbidden', 'denied', 'El proveedor denegó el acceso'],
    ['error', 'error', 'No se pudo sincronizar'],
  ] as const)('avisa junto a los datos si su estado es %s', async (state, expected, title) => {
    fixture.componentInstance.freshness.set(freshness(state));
    await respond(['Uno']);

    expect(kind()).toBe(expected);
    expect(text('[role=status]')).toContain(title);
    expect(page.querySelector('time')?.getAttribute('datetime')).toBe(SYNC);
    expect(text('ul')).toBe('Uno');
  });

  it('solo indica la fecha si los datos están al día', async () => {
    fixture.componentInstance.freshness.set(freshness('current'));
    await respond(['Uno']);
    expect(kind()).toBeNull();
    expect(text('[role=status]')).toContain('Actualizado: ');
    expect(page.querySelector('time')).not.toBeNull();
  });

  it.each(['never_synced', 'syncing', 'stale', 'partial', 'forbidden', 'error'] as const)(
    'no afirma que no hay datos si nunca se obtuvieron: %s',
    async (state) => {
      fixture.componentInstance.freshness.set(freshness(state, null));
      await respond([]);
      expect(page.textContent).not.toContain('No hay proyectos');
      expect(text('[role=status]')).toContain('ninguna conocida');
      expect(page.querySelector('time')).toBeNull();
    },
  );

  it('no afirma que no hay datos si falta información', async () => {
    fixture.componentInstance.freshness.set(freshness('partial'));
    await respond([]);
    expect(page.textContent).not.toContain('No hay proyectos');
    expect(kind()).toBe('partial');
  });

  it.each(['current', 'stale', 'syncing', 'forbidden', 'error'] as const)(
    'indica que no había datos en la última sincronización: %s',
    async (state) => {
      fixture.componentInstance.freshness.set(freshness(state));
      await respond([]);
      expect(text('[role=status]')).toContain('No hay proyectos');
      expect(page.querySelector('time')).not.toBeNull();
    },
  );

  it('usa un icono distinto en cada estado', async () => {
    const icons = new Set([page.querySelector('path')?.getAttribute('d')]);
    await respond([]);
    icons.add(page.querySelector('path')?.getAttribute('d'));
    await respond(['Uno']);
    for (const state of ['never_synced', 'stale', 'partial', 'forbidden', 'error'] as const) {
      fixture.componentInstance.freshness.set(freshness(state));
      await settle();
      icons.add(page.querySelector('path')?.getAttribute('d'));
    }
    expect(icons.size).toBe(7);
  });
});
