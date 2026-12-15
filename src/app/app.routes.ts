import { Routes } from '@angular/router';

export const routes: Routes = [
  { 
    path: '', 
    redirectTo: 'log', 
    pathMatch: 'full' 
  },
  { 
    path: 'log', 
    // Lazy load the component
    loadComponent: () => import('./features/moods/log/log.component').then(m => m.LogComponent) 
  },
  { 
    path: 'history', 
    loadComponent: () => import('./features/history/history.component').then(m => m.HistoryComponent) 
  },
  { 
    path: 'settings', 
    loadComponent: () => import('./features/settings/settings.component').then(m => m.SettingsComponent) 
  },
  { 
    path: '**', 
    redirectTo: 'log' 
  }
];