import { Routes } from '@angular/router';
import { historyPeriodRedirectGuard } from '@features/history/data/history-redirect.guard';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'log',
    pathMatch: 'full',
  },
  {
    path: 'log',
    // Lazy load the component
    loadComponent: () => import('@features/moods/log/log.component').then((m) => m.LogComponent),
  },
  {
    path: 'history',
    // History shell (range toggle + period nav); the subpages are lazy-loaded children.
    loadComponent: () =>
      import('@features/history/history.component').then((m) => m.HistoryComponent),
    children: [
      {
        path: 'week',
        canActivate: [historyPeriodRedirectGuard('week')],
        children: [],
      },
      {
        path: 'week/:period',
        loadComponent: () =>
          import('@features/history/pages/period-view/period-view.component').then(
            (m) => m.HistoryPeriodViewComponent,
          ),
      },
      {
        path: 'month',
        canActivate: [historyPeriodRedirectGuard('month')],
        children: [],
      },
      {
        path: 'month/:period',
        loadComponent: () =>
          import('@features/history/pages/period-view/period-view.component').then(
            (m) => m.HistoryPeriodViewComponent,
          ),
      },
      {
        path: 'year',
        canActivate: [historyPeriodRedirectGuard('year')],
        children: [],
      },
      {
        path: 'year/:period',
        loadComponent: () =>
          import('@features/history/pages/year-view/year-view.component').then(
            (m) => m.YearViewComponent,
          ),
      },
      {
        path: '',
        redirectTo: 'month',
        pathMatch: 'full',
      },
    ],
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
];
