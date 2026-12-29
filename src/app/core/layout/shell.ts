import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, skip } from 'rxjs';
import { ApiError } from '../api/api-error';
import { ActiveOrganization } from '../organization/active-organization';
import { NoOrganization } from '../organization/no-organization';
import { OrganizationSwitcher } from '../organization/organization-switcher';
import { Session } from '../session/session';
import { NAVIGATION } from './navigation';

@Component({
  selector: 'app-shell',
  imports: [
    NgTemplateOutlet,
    NoOrganization,
    OrganizationSwitcher,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
  ],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class Shell {
  private readonly session = inject(Session);

  protected readonly navigation = NAVIGATION;
  protected readonly user = this.session.user;
  protected readonly organization = inject(ActiveOrganization);
  protected readonly organizationNotice = signal('');
  protected readonly closing = signal(false);
  protected readonly logoutError = signal<string | null>(null);
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');
  private readonly menu = viewChild.required<ElementRef<HTMLDialogElement>>('menu');

  constructor() {
    // Tras cambiar de página, el foco pasa al contenido. En la carga inicial no se mueve.
    const router = inject(Router);
    router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        skip(router.navigated ? 0 : 1),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.closeMenu();
        this.focusMain();
      });
  }

  protected organizationSwitched(): void {
    this.closeMenu();
    this.focusMain();
    const name = this.organization.current()?.organization.name;
    this.organizationNotice.set(name ? `Ahora consultas ${name}.` : '');
  }

  protected logout(): void {
    if (this.closing()) return;

    this.closing.set(true);
    this.logoutError.set(null);
    this.session.logout().subscribe({
      error: (error: unknown) => {
        this.closing.set(false);
        // Con un 401 la sesión ya había terminado y Session se encarga de redirigir.
        if (error instanceof ApiError && error.status === 401) return;
        this.logoutError.set('No se pudo cerrar la sesión. Sigue abierta: inténtalo de nuevo.');
      },
    });
  }

  protected openMenu(): void {
    this.menu().nativeElement.showModal();
  }

  protected closeMenu(): void {
    this.menu().nativeElement.close();
  }

  /** El contenido del diálogo ocupa toda su superficie: un clic directo es en el fondo. */
  protected closeOnBackdrop(event: MouseEvent): void {
    if (event.target === this.menu().nativeElement) this.closeMenu();
  }

  protected skipToContent(event: Event): void {
    event.preventDefault();
    this.focusMain();
  }

  private focusMain(): void {
    this.main().nativeElement.focus();
  }
}
