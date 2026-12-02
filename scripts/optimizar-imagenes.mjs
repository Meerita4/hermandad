// Genera las versiones WebP (800 y 1600 px) de las fotos JPEG de public/images
// que aún no las tengan. Uso:  npm run imagenes
import sharp from 'sharp';
import { readdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const carpeta = join(process.cwd(), 'public', 'images');
let creadas = 0;

for (const archivo of readdirSync(carpeta)) {
  if (!/\.jpe?g$/i.test(archivo)) continue;
  const base = archivo.replace(/\.jpe?g$/i, '');
  const original = readFileSync(join(carpeta, archivo));
  for (const ancho of [800, 1600]) {
    const destino = join(carpeta, `${base}-${ancho}.webp`);
    if (existsSync(destino)) continue;
    const webp = await sharp(original)
      .rotate()
      .resize({ width: ancho, withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer();
    writeFileSync(destino, webp);
    creadas++;
    console.log(`✓ ${base}-${ancho}.webp`);
  }
}

console.log(creadas ? `Listo: ${creadas} imágenes WebP creadas.` : 'Todas las fotos ya tienen su versión WebP.');
