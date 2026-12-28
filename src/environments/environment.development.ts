import { AppConfig } from '../app/core/config/app-config';

// La API se sirve en el mismo origen. Este archivo es público: no incluyas secretos.
export const environment: AppConfig = {
  production: false,
  apiBaseUrl: '/api/v1',
};
