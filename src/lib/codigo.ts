import JsBarcode from 'jsbarcode';

// Trazo SVG del Code 128. Cada unidad de ancho es un módulo (la barra más delgada).
export function trazoCodigo(codigo: string): { trazo: string; modulos: number } {
  const datos: { encodings?: { data: string }[] } = {};
  JsBarcode(datos, codigo, { format: 'CODE128' });
  const bits = (datos.encodings ?? []).map((e) => e.data).join('');
  let trazo = '';
  for (let i = 0; i < bits.length; ) {
    let j = i;
    while (bits[j] === bits[i]) j++;
    if (bits[i] === '1') trazo += `M${i} 0h${j - i}v1h-${j - i}z`;
    i = j;
  }
  return { trazo, modulos: bits.length };
}
