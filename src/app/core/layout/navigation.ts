export interface NavigationItem {
  readonly label: string;
  readonly path: string;
}

/** Solo funciones disponibles. Cada sección se añade cuando se implementa. */
export const NAVIGATION: readonly NavigationItem[] = [{ label: 'Inicio', path: '/' }];
