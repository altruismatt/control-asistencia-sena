import { describe, expect, it } from 'vitest';
import { parseAuthCallbackParams } from '../authUrl.js';

describe('parseAuthCallbackParams', () => {
  it('detecta modo recuperación desde hash fragment de Supabase Auth', () => {
    const parsed = parseAuthCallbackParams(
      '#access_token=abc123&expires_in=3600&token_type=bearer&type=recovery',
      ''
    );
    expect(parsed.isRecovery).toBe(true);
    expect(parsed.hasError).toBe(false);
  });

  it('detecta modo recuperación desde query params (PKCE / search)', () => {
    const parsed = parseAuthCallbackParams('', '?code=xyz987&type=recovery');
    expect(parsed.isRecovery).toBe(true);
    expect(parsed.hasError).toBe(false);
  });

  it('traduce enlaces expirados (otp_expired) sin activar modo recuperación', () => {
    const parsed = parseAuthCallbackParams(
      '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
      ''
    );
    expect(parsed.isRecovery).toBe(false);
    expect(parsed.hasError).toBe(true);
    expect(parsed.errorCode).toBe('otp_expired');
    expect(parsed.errorMessage).toMatch(/expiró/i);
  });

  it('devuelve flags en falso cuando la URL no trae parámetros auth', () => {
    expect(parseAuthCallbackParams('', '')).toEqual({
      isRecovery: false,
      hasError: false,
      errorCode: '',
      errorMessage: '',
    });
  });
});
