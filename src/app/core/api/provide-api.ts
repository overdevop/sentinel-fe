import { provideHttpClient, withInterceptors, withNoXsrfProtection } from '@angular/common/http';
import { EnvironmentProviders } from '@angular/core';
import { csrfInterceptor, errorInterceptor, organizationInterceptor } from './api-interceptors';

/** El orden importa: los errores se convierten al final, después del reintento por CSRF. */
export function provideApi(): EnvironmentProviders {
  return provideHttpClient(
    // csrfInterceptor sustituye al de Angular, que no renueva el token.
    withNoXsrfProtection(),
    withInterceptors([errorInterceptor, organizationInterceptor, csrfInterceptor]),
  );
}
