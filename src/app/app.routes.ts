import { Routes } from '@angular/router';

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
        loadComponent: () =>
          import('@features/history/pages/week-view/week-view.component').then(
            (m) => m.WeekViewComponent,
          ),
      },
      {
        path: 'month',
        loadComponent: () =>
          import('@features/history/pages/month-view/month-view.component').then(
            (m) => m.HistoryMonthViewComponent,
          ),
      },
      {
        path: 'year',
        loadComponent: () =>
          import('@features/history/pages/year-view/year-view.component').then(
            (m) => m.YearViewComponent,
          ),
      },
      { path: '', redirectTo: 'month', pathMatch: 'full' },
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
