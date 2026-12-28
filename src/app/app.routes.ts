import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'SENTINEL',
    loadComponent: () => import('./features/home/home').then((m) => m.Home),
  },
  {
    path: '**',
    title: 'Página no encontrada · SENTINEL',
    loadComponent: () => import('./features/not-found/not-found').then((m) => m.NotFound),
  },
];
