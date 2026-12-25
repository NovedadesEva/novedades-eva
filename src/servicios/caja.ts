import { pedir, supabase } from '../lib/supabase';

export type FormaPago = 'efectivo' | 'tarjeta' | 'transferencia';
export interface Turno {
  id: string; caja: number; usuario_id: string; fondo: number; abierto_en: string;
  cerrado_en: string | null; esperado: number | null; contado: number | null;
  perfiles?: { nombre: string } | null;
}
export interface Resumen { fondo: number; efectivo: number; tarjeta: number; transferencia: number; movimientos: number; esperado: number; tickets: number }
export interface Corte { esperado: number; contado: number; diferencia: number }
export interface Venta {
  id: string; turno: string; forma: FormaPago; total: number; recibido: number | null;
  items: { id: string; cantidad: number }[];
}
export interface Detalle {
  producto_id: string; cantidad: number; devuelto: number; precio: number;
  productos: { codigo: string; nombre: string; variante: string };
}
export interface VentaGuardada { id: string; folio: number; forma_pago: FormaPago; total: number; creado_en: string; venta_detalle: Detalle[] }

// Antes de reintentar se revisa si el intento anterior sí quedó guardado.
async function buscarPrevio<T>(tabla: string, columna: string, id: string): Promise<T | null> {
  const filas = await pedir<Record<string, T>[]>(supabase.from(tabla).select(columna).eq('id', id));
  return filas[0]?.[columna] ?? null;
}

export async function miTurno(usuario: string): Promise<Turno | null> {
  const filas = await pedir<Turno[]>(
    supabase.from('turnos').select('*').eq('usuario_id', usuario).is('cerrado_en', null).order('abierto_en').limit(1),
  );
  return filas[0] ?? null;
}
export const listarTurnos = () =>
  pedir<Turno[]>(supabase.from('turnos').select('*,perfiles(nombre)').order('abierto_en', { ascending: false }).limit(30));
export const abrirTurno = (caja: number, fondo: number) => pedir<string>(supabase.rpc('abrir_turno', { p_caja: caja, p_fondo: fondo }));
export const resumenTurno = (id: string) => pedir<Resumen>(supabase.rpc('resumen_turno', { p_turno: id }).single());
export const cerrarTurno = (id: string, contado: number) =>
  pedir<Corte>(supabase.rpc('cerrar_turno', { p_turno: id, p_contado: contado }).single());

export async function registrarVenta(v: Venta, reintento: boolean): Promise<number> {
  const previo = reintento ? await buscarPrevio<number>('ventas', 'folio', v.id) : null;
  return previo ?? pedir<number>(supabase.rpc('registrar_venta', {
    p_id: v.id, p_turno: v.turno, p_forma_pago: v.forma, p_total: v.total, p_recibido: v.recibido, p_items: v.items,
  }));
}

export interface Efectivo { id: string; turno: string; monto: number; motivo: string }
export async function registrarEfectivo(e: Efectivo, reintento: boolean): Promise<void> {
  if (reintento && (await buscarPrevio('efectivo_movimientos', 'id', e.id))) return;
  await pedir(supabase.rpc('registrar_efectivo', { p_id: e.id, p_turno: e.turno, p_monto: e.monto, p_motivo: e.motivo }));
}

const CAMPOS_VENTA = 'id,folio,forma_pago,total,creado_en,venta_detalle(producto_id,cantidad,devuelto,precio,productos(codigo,nombre,variante))';

// Las últimas ventas; o la de un folio; o las que incluyen alguno de esos productos.
export function buscarVentas(f: { folio?: number; productos?: string[] } = {}): Promise<VentaGuardada[]> {
  let q = f.productos
    ? supabase.from('ventas').select(`${CAMPOS_VENTA},filtro:venta_detalle!inner(producto_id)`).in('filtro.producto_id', f.productos)
    : supabase.from('ventas').select(CAMPOS_VENTA);
  if (f.folio) q = q.eq('folio', f.folio);
  return pedir<VentaGuardada[]>(q.order('folio', { ascending: false }).limit(30));
}
export interface Devolucion { id: string; venta: string; turno: string; items: { id: string; cantidad: number }[] }
export async function registrarDevolucion(d: Devolucion, reintento: boolean): Promise<number> {
  const previo = reintento ? await buscarPrevio<number>('devoluciones', 'total', d.id) : null;
  return previo ?? pedir<number>(supabase.rpc('registrar_devolucion', { p_id: d.id, p_venta: d.venta, p_turno: d.turno, p_items: d.items }));
}
