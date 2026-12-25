import { ZONA } from '../config';

const pesos = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const fechaHora = new Intl.DateTimeFormat('es-MX', { timeZone: ZONA, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

export const dinero = (n: number) => pesos.format(n).replace(/^-/, '−');
export const entero = (n: number) => n.toLocaleString('es-MX');
export const fecha = (iso: string) => fechaHora.format(new Date(iso));

// Las cuentas se hacen en centavos para no arrastrar decimales falsos.
export const centavos = (n: number) => Math.round(n * 100);
export const sumar = (partes: { precio: number; cantidad: number }[]) =>
  partes.reduce((a, p) => a + centavos(p.precio) * p.cantidad, 0) / 100;

// "1,250.50" -> 1250.5. Devuelve null si no es una cantidad válida.
export function leerDinero(texto: string): number | null {
  const limpio = texto.replace(/[$\s]/g, '');
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d{1,2})?$/.test(limpio)) return null;
  const n = Number(limpio.replace(/,/g, ''));
  return n <= 99999999 ? n : null;
}

export function leerEntero(texto: string): number | null {
  return /^\d{1,7}$/.test(texto.trim()) ? Number(texto) : null;
}

// Fecha de hoy en Mérida como AAAA-MM-DD, sin importar la zona de la PC.
const dia = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA });
export const hoy = () => dia.format(new Date());
export const diaDe = (iso: string) => dia.format(new Date(iso));
export function sumarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const diaCorto = (dia: string) =>
  new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(new Date(`${dia}T00:00:00Z`));

// Igual que la columna "busqueda" de la base.
export const sinAcentos = (t: string) => t.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
