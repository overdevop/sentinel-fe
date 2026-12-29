import { Provider, signal } from '@angular/core';
import { of } from 'rxjs';
import me from '../../../../contract/fixtures/me-organization-admin.json';
import { Me } from '../api/generated/types.gen';
import { Session } from './session';

/** Sesión iniciada con datos ficticios, para probar páginas privadas sin la API. */
export function provideFakeSession(): Provider {
  const user = me.value.data as Me;

  return { provide: Session, useValue: { user: signal(user), ensureLoaded: () => of(user) } };
}
