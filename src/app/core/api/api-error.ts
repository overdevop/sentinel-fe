import { HttpErrorResponse } from '@angular/common/http';
import { Error as ErrorBody } from './generated/types.gen';

/** Error de la API o de la conexión, con una forma única para toda la aplicación. */
export class ApiError extends Error {
  override readonly name = 'ApiError';

  private constructor(
    /** Estado HTTP, o 0 si no hubo respuesta. */
    readonly status: number,
    /** Código estable del contrato, `NETWORK_ERROR` o `UNEXPECTED_RESPONSE`. */
    readonly code: string,
    message: string,
    /** Permite localizar el error en los registros del backend. */
    readonly requestId: string | null,
    readonly details: Readonly<Record<string, unknown>>,
  ) {
    super(message);
  }

  static from(response: HttpErrorResponse): ApiError {
    if (response.status === 0) {
      return new ApiError(
        0,
        'NETWORK_ERROR',
        'No se pudo conectar con SENTINEL. Revisa tu conexión e inténtalo de nuevo.',
        null,
        {},
      );
    }

    if (isErrorBody(response.error)) {
      const { code, message, requestId, details } = response.error.error;
      return new ApiError(
        response.status,
        code,
        message,
        requestId,
        isRecord(details) ? details : {},
      );
    }

    // Por ejemplo, una página de error del proxy. Su contenido no se muestra.
    return new ApiError(
      response.status,
      'UNEXPECTED_RESPONSE',
      'SENTINEL respondió de forma inesperada. Inténtalo de nuevo en unos minutos.',
      null,
      {},
    );
  }

  /** Mensajes de validación de un campo. */
  fieldErrors(field: string): readonly string[] {
    const fields = this.details['fields'];
    const messages = isRecord(fields) && Object.hasOwn(fields, field) ? fields[field] : [];

    return Array.isArray(messages) ? messages.filter((message) => typeof message === 'string') : [];
  }
}

function isErrorBody(body: unknown): body is ErrorBody {
  if (!isRecord(body) || !isRecord(body['error'])) return false;
  const { code, message, requestId } = body['error'];

  return typeof code === 'string' && typeof message === 'string' && typeof requestId === 'string';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
