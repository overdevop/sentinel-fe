import { Provider, inject, signal } from '@angular/core';
import { of } from 'rxjs';
import me from '../../../../contract/fixtures/me-organization-admin.json';
import { Me } from '../api/generated/types.gen';
import { ActiveOrganization } from '../organization/active-organization';
import { Session } from './session';

/** Sesión iniciada con datos ficticios, para probar páginas privadas sin la API. */
export function provideFakeSession(): Provider {
  const user = me.value.data as Me;

  return {
    provide: Session,
    useFactory: () => {
      inject(ActiveOrganization).update(user.memberships);

      return { user: signal(user), ensureLoaded: () => of(user) };
    },
  };
}
