import { Component, inject, output } from '@angular/core';
import { Router } from '@angular/router';
import { ActiveOrganization } from './active-organization';

/**
 * El cambio se confirma con un botón: en algunos navegadores, recorrer la lista con las flechas ya
 * modifica su valor.
 */
@Component({
  selector: 'app-organization-switcher',
  template: `
    @if (organization.memberships().length > 1) {
      <form (submit)="change($event, choice.value)">
        <label>
          Organización
          <select #choice>
            @for (item of organization.memberships(); track item.organization.id) {
              <option
                [value]="item.organization.id"
                [selected]="item.organization.id === organization.id()"
              >
                {{ item.organization.name }}
              </option>
            }
          </select>
        </label>
        <button type="submit">Cambiar</button>
      </form>
    } @else if (organization.current(); as current) {
      <p>
        <span>Organización</span>
        {{ current.organization.name }}
      </p>
    }
  `,
  styleUrl: './organization-switcher.scss',
})
export class OrganizationSwitcher {
  readonly switched = output();

  protected readonly organization = inject(ActiveOrganization);
  private readonly router = inject(Router);

  protected async change(event: Event, id: string): Promise<void> {
    event.preventDefault();

    if (id !== this.organization.id()) {
      // La página actual puede mostrar un recurso que no existe en la otra organización.
      const left = this.router.url === '/' || (await this.router.navigateByUrl('/'));
      if (!left) return;
      this.organization.select(id);
    }

    this.switched.emit();
  }
}
