import { describe, expect, it } from 'vitest';
import { buildSectionsForRole, ROLE_LABELS } from '../guideContent.js';

describe('guideContent role-based documentation', () => {
  it('muestra al Aprendiz únicamente secciones de consulta y radicación de excusas', () => {
    const sections = buildSectionsForRole('aprendiz');
    const ids = sections.map((s) => s.id);
    expect(ids).toEqual([
      'consultar-asistencia',
      'significado-estados',
      'excusas-aprendiz',
      'privacidad-aprendiz',
    ]);
    expect(ROLE_LABELS.aprendiz.restrictions.length).toBeGreaterThanOrEqual(3);
  });

  it('muestra al Administrador los 6 módulos operativos pero excluye la gestión de Permisos', () => {
    const sections = buildSectionsForRole('administrador');
    const ids = sections.map((s) => s.id);
    expect(ids).toEqual([
      'centros',
      'cargar-ficha',
      'tomar-asistencia',
      'editar-borrar-ficha',
      'exportacion',
      'excusas-admin',
    ]);
    expect(ids).not.toContain('permisos-superadmin');
  });

  it('muestra al Superadministrador todas las secciones incluyendo Excusas, Permisos y Seguridad', () => {
    const sections = buildSectionsForRole('superadmin');
    const ids = sections.map((s) => s.id);
    expect(ids).toContain('excusas-admin');
    expect(ids).toContain('permisos-superadmin');
    expect(ids).toContain('seguridad-bd');
    expect(sections).toHaveLength(8);
  });

  it('muestra al Visitante la explicación de inicio de sesión por roles y consulta rápida', () => {
    const sections = buildSectionsForRole('visitante');
    expect(sections.map((s) => s.id)).toEqual(['login-roles', 'consulta-aprendiz-publica']);
  });
});
