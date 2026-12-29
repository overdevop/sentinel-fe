import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../environments/environment';
import { appConfig } from './app.config';
import { APP_CONFIG } from './core/config/app-config';
import { provideFakeSession } from './core/session/session.testing';

describe('aplicación', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [appConfig.providers, provideFakeSession()] });
  });

  it.each([
    { url: '/', heading: 'Inicio', title: 'Inicio · SENTINEL' },
    {
      url: '/no-existe',
      heading: 'Página no encontrada',
      title: 'Página no encontrada · SENTINEL',
    },
  ])('muestra $heading en $url', async ({ url, heading, title }) => {
    const harness = await RouterTestingHarness.create(url);

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe(heading);
    expect(TestBed.inject(Title).getTitle()).toBe(title);
  });

  it('usa la API en el mismo origen', () => {
    expect(TestBed.inject(APP_CONFIG)).toBe(environment);
    expect(environment.apiBaseUrl).toBe('/api/v1');
  });
});
