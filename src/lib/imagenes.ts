import { existsSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Devuelve el srcset de las versiones WebP de una foto de public/images, o
 * undefined si no existen (entonces se usa la JPEG normal y nada se rompe).
 *
 * Para "/images/foto.jpeg" se buscan "/images/foto-800.webp" y "/images/foto-1600.webp".
 * Se comprueba al construir la web, no en el navegador del visitante.
 *
 * @param src    Ruta de la JPEG, p. ej. "/images/ayh1.jpeg"
 * @param ancho  Anchura real en píxeles de la JPEG original (por defecto 1600)
 */
export function webpSrcset(src: string, ancho = 1600): string | undefined {
  if (!/\.jpe?g$/i.test(src)) return undefined;
  const base = src.replace(/\.jpe?g$/i, '');
  const existe = (ruta: string) => existsSync(join(process.cwd(), 'public', ruta));

  const variantes: string[] = [];
  if (existe(`${base}-800.webp`)) variantes.push(`${base}-800.webp ${Math.min(800, ancho)}w`);
  if (ancho > 800 && existe(`${base}-1600.webp`)) variantes.push(`${base}-1600.webp ${Math.min(1600, ancho)}w`);
  return variantes.length ? variantes.join(', ') : undefined;
}
