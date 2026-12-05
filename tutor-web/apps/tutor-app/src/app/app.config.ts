import {
  provideHttpClient,
  withFetch,
  withInterceptors,
} from '@angular/common/http';
import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { MAT_CARD_CONFIG } from '@angular/material/card';
import { provideRouter } from '@angular/router';
import { apiErrorInterceptor } from '@tutor-web/api';
import { authInterceptor, provideTutorAuth } from '@tutor-web/auth';
import { environment } from '../environments/environment';
import { appRoutes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(appRoutes),
    { provide: MAT_CARD_CONFIG, useValue: { appearance: 'outlined' } },
    provideHttpClient(
      withFetch(),
      withInterceptors([apiErrorInterceptor, authInterceptor]),
    ),
    provideTutorAuth(environment.auth),
  ],
};
