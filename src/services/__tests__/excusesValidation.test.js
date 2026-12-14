import { describe, expect, it } from 'vitest';
import { validateExcusaFile } from '../attendanceService.js';

describe('validateExcusaFile', () => {
  it('acepta archivos PDF e imágenes permitidas dentro del límite de 5 MB', () => {
    expect(
      validateExcusaFile({
        name: 'incapacidad_eps.pdf',
        type: 'application/pdf',
        size: 250 * 1024,
      })
    ).toEqual({ ext: 'pdf', mime: 'application/pdf' });

    expect(
      validateExcusaFile({
        name: 'FOTO_CITA.JPG',
        type: '',
        size: 1024 * 1024,
      })
    ).toEqual({ ext: 'jpg', mime: 'image/jpeg' });

    expect(
      validateExcusaFile({
        name: 'soporte.webp',
        type: 'image/webp',
        size: 400 * 1024,
      })
    ).toEqual({ ext: 'webp', mime: 'image/webp' });
  });

  it('rechaza archivos faltantes, formatos no soportados o mayores a 5 MB', () => {
    expect(() => validateExcusaFile(null)).toThrow(/Selecciona un archivo/i);
    expect(() =>
      validateExcusaFile({
        name: 'virus.exe',
        type: 'application/octet-stream',
        size: 1024,
      })
    ).toThrow(/Formato no compatible/i);
    expect(() =>
      validateExcusaFile({
        name: 'incapacidad_pesada.pdf',
        type: 'application/pdf',
        size: 6 * 1024 * 1024,
      })
    ).toThrow(/límite de 5 MB/i);
  });
});
