import { pedir, supabase } from '../lib/supabase';

export interface Dia { dia: string; tickets: number; ventas: number; costo: number; utilidad: number }
export interface MasVendido { id: string; codigo: string; nombre: string; variante: string; piezas: number; ventas: number; utilidad: number }

export interface PorRevisar { tipo: 'perdida' | 'margen' | 'sin_costo' | 'parado'; total: number; id: string; codigo: string; nombre: string; variante: string; precio: number; costo: number; existencia: number }
export const productosPorRevisar = () => pedir<PorRevisar[]>(supabase.rpc('productos_por_revisar'));
export const ventasPorDia = (desde: string, hasta: string) =>
  pedir<Dia[]>(supabase.rpc('reporte_ventas', { p_desde: desde, p_hasta: hasta }));
export const masVendidos = (desde: string, hasta: string) =>
  pedir<MasVendido[]>(supabase.rpc('reporte_productos', { p_desde: desde, p_hasta: hasta, p_limite: 10 }));
