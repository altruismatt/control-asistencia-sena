import { describe, expect, it } from 'vitest';
import { isValidSupabaseUrl, normalizeSupabaseUrl } from '../supabaseClient.js';

describe('supabaseClient URL normalization', () => {
  it('mantiene intacta la URL base válida de Supabase', () => {
    expect(normalizeSupabaseUrl('https://abcdefghijkl.supabase.co/')).toBe(
      'https://abcdefghijkl.supabase.co'
    );
    expect(isValidSupabaseUrl('https://abcdefghijkl.supabase.co')).toBe(true);
  });

  it('limpia rutas /rest/v1 pegadas por error', () => {
    expect(normalizeSupabaseUrl('https://abcdefghijkl.supabase.co/rest/v1')).toBe(
      'https://abcdefghijkl.supabase.co'
    );
    expect(
      normalizeSupabaseUrl('https://abcdefghijkl.supabase.co/rest/v1/centros_formacion')
    ).toBe('https://abcdefghijkl.supabase.co');
  });

  it('convierte una URL del dashboard de Supabase a su URL de API y rechaza URLs genéricas del dashboard', () => {
    expect(
      normalizeSupabaseUrl('https://supabase.com/dashboard/project/abcdefghijkl/settings/api')
    ).toBe('https://abcdefghijkl.supabase.co');
    expect(isValidSupabaseUrl('https://supabase.com/dashboard/projects')).toBe(false);
  });
});
