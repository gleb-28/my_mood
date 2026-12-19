import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { HistoryRange } from './history.models';
import { currentPeriodDate, formatPeriodParam } from './history-route.utils';

/** Redirects a bare /history/:range to the current period for that range. */
export function historyPeriodRedirectGuard(range: HistoryRange): CanActivateFn {
  return (): UrlTree => {
    const router = inject(Router);
    return router.createUrlTree(['/history', range, formatPeriodParam(range, currentPeriodDate(range))]);
  };
}
