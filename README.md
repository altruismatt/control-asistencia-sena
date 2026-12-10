# Control de Asistencia SENA

Aplicación web Mobile-First (PWA instalable en celulares y PC) con **pantalla unificada de inicio de sesión** y **3 roles de acceso con seguridad real en Supabase**:

1. **Superadministrador (`superadmin`):** Acceso total al sistema más la pestaña **Permisos**, desde la cual puede asignar, cambiar o revocar roles (`superadmin`, `administrador`, `aprendiz`) por correo electrónico.
2. **Administrador (`administrador`):** Gestiona Centros de Formación, importa/edita/borra Fichas (PDF, Excel, Word, CSV, TXT, HTML), toma asistencia en un toque y exporta reportes Excel/CSV.
3. **Aprendiz (`aprendiz`):** Pantalla de solo lectura básica (muestra su estado de asistencia, centro, ficha, programa, hora e historial reciente) sin permisos de modificación ni acceso a datos de otros aprendices.

## Configuración de Base de Datos y Primer Superadmin (Supabase)

1. Crea un proyecto en [Supabase](https://supabase.com).
2. Abre **SQL Editor** y ejecuta [`supabase/migration.sql`](supabase/migration.sql).
3. Crea tu cuenta desde **Crear cuenta** en la app (o en **Supabase → Authentication → Users**).
4. Autoriza tu primer usuario `superadmin` ejecutando en **SQL Editor**:
   ```sql
   INSERT INTO public.perfiles_usuarios (email, rol)
   VALUES ('tu-correo@ejemplo.com', 'superadmin')
   ON CONFLICT (email) DO UPDATE SET rol = 'superadmin';
   ```
5. Desde ese momento, al iniciar sesión verás la pestaña **Permisos** para administrar a todos los demás usuarios sin tocar SQL.

## Scripts de Desarrollo

```bash
npm install
npm test
npm run lint
npm run build
```
