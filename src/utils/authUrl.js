/**
 * Analiza los parámetros de URL (hash o query string) generados por Supabase Auth
 * al regresar desde un enlace de recuperación de contraseña o verificación.
 */
export function parseAuthCallbackParams(hash = '', search = '') {
  const cleanHash = String(hash ?? '').replace(/^#/, '');
  const cleanSearch = String(search ?? '').replace(/^\?/, '');

  const hashParams = new URLSearchParams(cleanHash);
  const searchParams = new URLSearchParams(cleanSearch);

  const getParam = (key) => hashParams.get(key) || searchParams.get(key) || '';

  const type = getParam('type').toLowerCase();
  const error = getParam('error');
  const errorCode = getParam('error_code').toLowerCase();
  const errorDescription = getParam('error_description');

  const hasError = Boolean(error || errorCode || errorDescription);
  let errorMessage = '';

  if (hasError) {
    const descLower = errorDescription.toLowerCase();
    if (errorCode === 'otp_expired' || descLower.includes('expired')) {
      errorMessage =
        'El enlace de recuperación expiró o ya fue utilizado. Solicita uno nuevo con tu correo.';
    } else if (error === 'access_denied' || errorCode === 'access_denied') {
      errorMessage =
        'El enlace de recuperación no es válido o fue cancelado. Solicita uno nuevo.';
    } else {
      errorMessage = errorDescription || 'No se pudo validar el enlace de autenticación.';
    }
  }

  return {
    isRecovery: type === 'recovery' && !hasError,
    hasError,
    errorCode,
    errorMessage,
  };
}
