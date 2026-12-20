import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

async function bootstrap(): Promise<void> {
  // `crypto.randomUUID()` is secure-context only. On plain HTTP, load the tiny
  // polyfill lazily before any state code can generate ids.
  if (typeof crypto === 'undefined' || typeof crypto.randomUUID !== 'function') {
    await import('./app/core/helpers/random-uuid.polyfill');
  }
  await bootstrapApplication(App, appConfig);
}

bootstrap().catch((err) => console.error(err));
