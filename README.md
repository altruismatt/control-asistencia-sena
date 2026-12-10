# Control de Asistencia SENA

Aplicación web Mobile-First (PWA instalable en celulares y PC) con **2 pantallas diferenciadas por rol y seguridad real en Supabase**:

1. **Pantalla de Aprendiz (Solo lectura):** Consulta individual por número de documento y fecha mediante función RPC segura (`consultar_asistencia_aprendiz`). Muestra únicamente información básica (nombre, centro, ficha, programa, estado del día, hora y registros recientes) sin permitir modificaciones ni exponer datos de terceros.
2. **Pantalla de Administrador (Supabase Auth + RLS):** Protegida por inicio de sesión con correo y contraseña y verificación contra la tabla `public.administradores`. Permite gestionar Centros de Formación, importar o editar/eliminar Fichas (PDF, Excel, Word, CSV, TXT, HTML), marcar asistencia en un toque y exportar reportes a Excel y CSV.

## Stack Tecnológico
- **React + Vite + Tailwind CSS + Lucide Icons**
- **`@supabase/supabase-js`** (Base de datos + Auth + RLS + RPC)
- **`pdfjs-dist`**, **`xlsx`**, **`jszip`** para lectura local de documentos y exportación Excel/CSV

## Configuración de Base de Datos y Administrador (Supabase)

1. Crea un proyecto en [Supabase](https://supabase.com).
2. Abre **SQL Editor** y ejecuta [`supabase/migration.sql`](supabase/migration.sql).
3. En **Authentication → Users → Add user**, crea tu usuario administrador con correo y contraseña (activa *Auto Confirm User*).
4. Autoriza ese correo como administrador ejecutando en **SQL Editor**:
   ```sql
   INSERT INTO public.administradores (email)
   VALUES ('tu-correo@ejemplo.com')
   ON CONFLICT DO NOTHING;
   ```
5. Configura `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en `.env` (ver [`.env.example`](.env.example)) o en el modal **Configurar BD** dentro de la app.

## Scripts de Desarrollo

```bash
npm install
npm test
npm run lint
npm run build
```
