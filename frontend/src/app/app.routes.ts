import { Routes } from '@angular/router';
import { authGuard, guestGuard } from '@core/guards/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('@features/auth/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: '',
    canActivate: [authGuard],
    // Authenticated shell is lazy too: none of the app chunks load before login.
    loadComponent: () => import('./app-shell.component').then((m) => m.AppShellComponent),
    children: [
      {
        path: '',
        redirectTo: 'log',
        pathMatch: 'full',
      },
      {
        path: 'log',
        loadComponent: () =>
          import('@features/moods/log/log.component').then((m) => m.LogComponent),
      },
      {
        path: 'history',
        loadChildren: () =>
          import('@features/history/history.routes').then((m) => m.HISTORY_ROUTES),
      },
      {
        path: 'settings',
        loadComponent: () =>
          import('@features/settings/settings.component').then((m) => m.SettingsComponent),
      },
      {
        path: '**',
        redirectTo: 'log',
      },
    ],
  },
];
