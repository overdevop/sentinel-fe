import { Routes } from '@angular/router';
import { takeActivationToken } from './core/session/activation-token';
import { requireNoSession, requireSession } from './core/session/session-guards';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Iniciar sesión · SENTINEL',
    canActivate: [requireNoSession],
    loadComponent: () => import('./features/login/login').then((m) => m.Login),
  },
  {
    // La abren los enlaces que emite la API. No exige ni impide otra sesión.
    path: 'activar',
    title: 'Definir contraseña · SENTINEL',
    canActivate: [takeActivationToken],
    // También si se abre otro enlace con la página ya cargada.
    runGuardsAndResolvers: 'always',
    loadComponent: () => import('./features/activation/activation').then((m) => m.Activation),
  },
  {
    path: 'no-disponible',
    title: 'No disponible · SENTINEL',
    loadComponent: () => import('./features/unavailable/unavailable').then((m) => m.Unavailable),
  },
  {
    path: '',
    canActivate: [requireSession],
    // Se vuelve a comprobar en cada navegación, también con el botón atrás.
    runGuardsAndResolvers: 'always',
    loadComponent: () => import('./core/layout/shell').then((m) => m.Shell),
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'Inicio · SENTINEL',
        loadComponent: () => import('./features/home/home').then((m) => m.Home),
      },
      {
        path: '**',
        title: 'Página no encontrada · SENTINEL',
        loadComponent: () => import('./features/not-found/not-found').then((m) => m.NotFound),
      },
    ],
  },
];
