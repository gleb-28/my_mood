import { Routes } from '@angular/router';
import { historyPeriodRedirectGuard } from './data/history-redirect.guard';

/** Lazy history routes so history shell/guard chunks stay out of the initial bundle. */
export const HISTORY_ROUTES: Routes = [
  {
    path: '',
    // History shell (range toggle + period nav); subpages are lazy children.
    loadComponent: () => import('./history.component').then((m) => m.HistoryComponent),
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
];
