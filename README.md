# Control de Asistencia SENA

Aplicación web Mobile-First (PWA instalable en celulares y PC) para el control de asistencia de aprendices por **Centro de Formación**, **Ficha** y **Programa Formativo**, conectada a **Supabase**.

## Stack Tecnológico
- **React + Vite + Tailwind CSS + Lucide Icons**
- **`@supabase/supabase-js`** para persistencia en la nube
- **`pdfjs-dist`** para extracción local de texto de PDFs (SOFIA Plus) en el navegador
- **`xlsx`** para exportación a Excel (`.xlsx`) y CSV (`.csv`)

## Configuración de Base de Datos (Supabase)

1. Crea un proyecto en [Supabase](https://supabase.com).
2. Abre **SQL Editor** y ejecuta el script idempotente [`supabase/migration.sql`](supabase/migration.sql).  
   *(Crea o actualiza `centros_formacion`, `aprendices` incluyendo `programa_formativo`, y `asistencias`, junto con índices, restricciones `UNIQUE` y políticas RLS).*
3. Configura tus credenciales de una de estas dos formas:
   - **Archivo `.env`** en la raíz del proyecto (ver `.env.example`):
     ```env
     VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
     VITE_SUPABASE_ANON_KEY=tu-anon-key-aqui
     ```
   - **Modal de Configuración** dentro de la app (botón **Supabase / Configurar BD** en la esquina superior derecha) para pegar la URL y la Anon Key manualmente en el navegador y copiar el SQL de migración.

## Despliegue en la Nube (para usar desde cualquier celular o lugar)

El proyecto incluye configuración lista para **Firebase Hosting** (`firebase.json`), **Vercel** (`vercel.json`) y **Netlify** (`netlify.toml`), además de soporte PWA (`public/manifest.webmanifest`) para instalarlo en la pantalla de inicio del celular.

```bash
npm install
npm test
npm run lint
npm run build
```
