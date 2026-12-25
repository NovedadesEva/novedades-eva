import { pedir, supabase } from '../lib/supabase';

export type Tipo = 'inicial' | 'compra' | 'venta' | 'devolucion' | 'merma' | 'ajuste';
export const NOMBRE_TIPO: Record<Tipo, string> = {
  inicial: 'Existencia inicial', compra: 'Entrada por compra', venta: 'Venta',
  devolucion: 'Devolución', merma: 'Merma o daño', ajuste: 'Ajuste por conteo',
};
export interface Movimiento {
  id: number; tipo: Tipo; cantidad: number; costo: number; existencia_final: number; proveedor: string; nota: string; creado_en: string;
  productos: { codigo: string; nombre: string; variante: string }; perfiles: { nombre: string } | null;
}
export interface NuevoMovimiento {
  id: string; tipo: Tipo; proveedor: string; nota: string;
  items: { id: string; cantidad: number; costo?: number }[];
}
// La base ignora un id repetido, así que reintentar es seguro.
export const registrarMovimiento = (m: NuevoMovimiento) =>
  pedir<number>(supabase.rpc('registrar_movimiento', {
    p_operacion: m.id, p_tipo: m.tipo, p_items: m.items, p_proveedor: m.proveedor, p_nota: m.nota,
  }));

export function listarMovimientos(f: { producto?: string; tipo?: string }, limite: number): Promise<Movimiento[]> {
  let q = supabase.from('movimientos')
    .select('id,tipo,cantidad,costo,existencia_final,proveedor,nota,creado_en,productos(codigo,nombre,variante),perfiles(nombre)');
  if (f.producto) q = q.eq('producto_id', f.producto);
  if (f.tipo) q = q.eq('tipo', f.tipo);
  return pedir<Movimiento[]>(q.order('id', { ascending: false }).limit(limite));
}
