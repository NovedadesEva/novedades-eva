import { centavos, dinero, entero } from './formato';

// Reglas de los avisos, separadas de las pantallas. Ninguna impide trabajar: solo piden una segunda mirada.
export interface Consejo { grave: boolean; texto: string }

export const margen = (precio: number, costo: number) => (precio > 0 ? ((precio - costo) / precio) * 100 : 0);

// Precio redondo más bajo con el que queda al menos ese margen.
export const precioSugerido = (costo: number, minimo: number) => Math.ceil(centavos(costo) / (100 - minimo));

export function consejoPrecio(precio: number, costo: number, minimo: number): Consejo | null {
  if (costo <= 0) return null;
  const queda = (centavos(precio) - centavos(costo)) / 100;
  const sugerido = `Para que quede al menos ${minimo}%, véndelo en ${dinero(precioSugerido(costo, minimo))} o más.`;
  if (queda < 0) return { grave: true, texto: `Se vende más barato de lo que cuesta: pierdes ${dinero(-queda)} por pieza. ${minimo > 0 ? sugerido : ''}`.trim() };
  if (queda === 0) return { grave: true, texto: `No deja ganancia: se vende a lo mismo que cuesta. ${minimo > 0 ? sugerido : ''}`.trim() };
  if (margen(precio, costo) < minimo) return { grave: false, texto: `Deja muy poco: ${dinero(queda)} por pieza, el ${Math.floor(margen(precio, costo))}% del precio. ${sugerido}` };
  return null;
}

// Un cambio de más de la mitad casi siempre es un dedazo.
export const cambioBrusco = (antes: number, ahora: number) => antes > 0 && (ahora < antes / 2 || ahora > antes * 2);

export interface ConsejoCompra extends Consejo { corregirA?: number; revisarPrecio?: boolean }

export function consejosCompra(l: { cantidad: number; costo: number; precio: number; costoAnterior: number }, minimo: number): ConsejoCompra[] {
  const lista: ConsejoCompra[] = [];
  if (l.cantidad >= 1000) lista.push({ grave: true, texto: `¿De verdad llegaron ${entero(l.cantidad)} piezas? Revisa que no se haya colado un código.` });
  const porPieza = Math.round(centavos(l.costo) / Math.max(1, l.cantidad)) / 100;
  const pareceTotal = l.cantidad > 1 && l.precio > 0 && l.costo >= l.precio && porPieza > 0 && porPieza < l.precio
    && (l.costoAnterior <= 0 || (porPieza >= l.costoAnterior * 0.7 && porPieza <= l.costoAnterior * 1.4));
  if (pareceTotal) {
    lista.push({ grave: true, corregirA: porPieza, texto: `¿Pusiste el total de la compra? ${dinero(l.costo)} entre ${entero(l.cantidad)} piezas son ${dinero(porPieza)} cada una.` });
    return lista;
  }
  const precio = consejoPrecio(l.precio, l.costo, minimo);
  if (precio) lista.push({ ...precio, texto: `Con este costo: ${precio.texto.charAt(0).toLowerCase()}${precio.texto.slice(1)}`, revisarPrecio: true });
  else if (l.costoAnterior > 0 && l.costo > l.costoAnterior * 1.2) {
    lista.push({ grave: false, revisarPrecio: true, texto: `Subió de ${dinero(l.costoAnterior)} a ${dinero(l.costo)} por pieza. Revisa si conviene subir el precio.` });
  }
  return lista;
}
