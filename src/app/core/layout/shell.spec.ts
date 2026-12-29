import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { provideFakeSession } from '../session/session.testing';
import { NAVIGATION } from './navigation';

describe('Shell', () => {
  let harness: RouterTestingHarness;
  let page: HTMLElement;

  const find = <T extends HTMLElement>(selector: string): T => {
    const element = page.querySelector<T>(selector);
    if (!element) throw new Error(`No existe ${selector}`);
    return element;
  };

  beforeEach(async () => {
    // jsdom no implementa estos métodos. El foco y Escape se comprueban en un navegador real.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };

    TestBed.configureTestingModule({ providers: [provideRouter(routes), provideFakeSession()] });
    harness = await RouterTestingHarness.create('/');
    page = harness.fixture.nativeElement as HTMLElement;
    document.body.append(page);
  });

  it('solo enlaza páginas que existen', async () => {
    for (const { path } of NAVIGATION) {
      await harness.navigateByUrl(path);
      expect(find('h1').textContent).not.toBe('Página no encontrada');
    }
  });

  it('indica la página actual', () => {
    expect(find('.sidebar [aria-current="page"]').textContent).toBe('Inicio');
  });

  it('abre el menú y lo cierra con el botón o al hacer clic en el fondo', () => {
    const menu = find<HTMLDialogElement>('dialog');

    find('.header button').click();
    expect(menu.open).toBe(true);
    find('dialog button').click();
    expect(menu.open).toBe(false);

    find('.header button').click();
    find('.menu-content').click();
    expect(menu.open).toBe(true);
    menu.click();
    expect(menu.open).toBe(false);
  });

  it('cierra el menú al elegir la página actual', () => {
    find('.header button').click();
    find('dialog a').click();
    expect(find<HTMLDialogElement>('dialog').open).toBe(false);
  });

  it('lleva el foco al contenido al cambiar de página, pero no al cargar', async () => {
    expect(document.activeElement).not.toBe(find('main'));
    await harness.navigateByUrl('/no-existe');
    expect(document.activeElement).toBe(find('main'));
  });

  it('permite saltar la navegación', () => {
    find('.skip').click();
    expect(document.activeElement).toBe(find('main'));
  });
});
