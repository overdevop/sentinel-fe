import { Routes } from '@angular/router';
import { requireNoSession, requireSession } from './core/session/session-guards';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Iniciar sesión · SENTINEL',
    canActivate: [requireNoSession],
    loadComponent: () => import('./features/login/login').then((m) => m.Login),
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
