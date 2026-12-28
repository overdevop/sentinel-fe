import { InjectionToken } from '@angular/core';

export interface AppConfig {
  readonly production: boolean;
  /** Ruta base de la API, sin barra final. */
  readonly apiBaseUrl: string;
}

export const APP_CONFIG = new InjectionToken<AppConfig>('APP_CONFIG');
