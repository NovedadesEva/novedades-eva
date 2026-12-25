const LADO = 1200;
const META = 250 * 1024;

const aBlob = (c: HTMLCanvasElement, tipo: string, q: number) =>
  new Promise<Blob | null>((listo) => c.toBlob(listo, tipo, q));

export async function comprimir(archivo: File): Promise<Blob> {
  let mapa: ImageBitmap;
  try {
    mapa = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('No se pudo leer esa foto. Prueba con JPG, PNG o WebP.');
  }
  const escala = Math.min(1, LADO / Math.max(mapa.width, mapa.height));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.max(1, Math.round(mapa.width * escala));
  lienzo.height = Math.max(1, Math.round(mapa.height * escala));
  const ctx = lienzo.getContext('2d');
  if (!ctx) throw new Error('Este navegador no puede procesar fotos.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  ctx.drawImage(mapa, 0, 0, lienzo.width, lienzo.height);
  mapa.close();

  // Safari no genera WebP: devuelve otro tipo y entonces se usa JPEG.
  let tipo = 'image/webp';
  let foto = await aBlob(lienzo, tipo, 0.82);
  if (foto?.type !== tipo) {
    tipo = 'image/jpeg';
    foto = await aBlob(lienzo, tipo, 0.82);
  }
  for (let q = 0.7; foto && foto.size > META && q >= 0.4; q -= 0.1) foto = await aBlob(lienzo, tipo, q);
  if (!foto) throw new Error('No se pudo procesar la foto.');
  return foto;
}
