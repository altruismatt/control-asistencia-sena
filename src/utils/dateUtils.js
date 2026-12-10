/**
 * Utilidades de fecha, hora y normalización de texto en zona horaria local.
 */

/**
 * Devuelve la fecha local actual en formato YYYY-MM-DD.
 * Evita errores de desfase UTC (ej. en Colombia UTC-5 después de las 7:00 p. m.).
 */
export function getTodayLocalISO() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Devuelve la hora local actual en formato HH:MM:SS (24h) para columna TIME de PostgreSQL.
 */
export function getCurrentLocalTime() {
  const now = new Date();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
}

/**
 * Formatea una hora SQL (HH:MM:SS o HH:MM) en formato legible 12h (ej. "7:14 a. m.").
 */
export function formatTimeDisplay(timeStr) {
  if (!timeStr) return '—';
  const match = String(timeStr).match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!match) return timeStr;

  const hour24 = Number(match[1]);
  const minutes = match[2];
  const period = hour24 >= 12 ? 'p. m.' : 'a. m.';
  const hour12 = hour24 % 12 || 12;
  return `${hour12}:${minutes} ${period}`;
}

/**
 * Formatea una fecha YYYY-MM-DD a texto legible en español.
 */
export function formatDateDisplay(dateStr) {
  if (!dateStr) return '';
  const parts = String(dateStr).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const [year, month, day] = parts;
  const date = new Date(year, month - 1, day);
  return new Intl.DateTimeFormat('es-CO', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

/**
 * Normaliza cadenas para búsqueda insensible a mayúsculas y tildes.
 */
export function normalizeSearchText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}
