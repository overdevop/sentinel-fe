/**
 * Destino interno después de iniciar sesión. El valor llega en la URL, así que puede estar manipulado:
 * cualquier dirección que no sea una ruta propia se sustituye por el inicio.
 */
export function safeReturnUrl(value: string | null | undefined): string {
  const isInternal = !!value && /^\/(?![/\\])/.test(value) && !/[\\\p{Cc}]/u.test(value);

  return isInternal && !/^\/login(?=[/?#;]|$)/.test(value) ? value : '/';
}
