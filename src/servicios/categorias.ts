import { pedir, supabase } from '../lib/supabase';

export interface Categoria { id: number; nombre: string; activa: boolean; campos: string[] }

// Datos más comunes. En pantalla también se puede escribir cualquier otro.
export const DATOS_COMUNES = ['Color', 'Talla', 'Medida', 'Material', 'Modelo', 'Capacidad', 'Aroma', 'Sabor', 'Edad'];
export const MAX_DATOS = 8;
export const mismoDato = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export const listarCategorias = () => pedir<Categoria[]>(supabase.from('categorias').select('id,nombre,activa,campos').order('nombre'));
export const crearCategoria = (nombre: string) => pedir<Categoria>(supabase.from('categorias').insert({ nombre }).select('id,nombre,activa,campos').single());
export const cambiarCategoria = (id: number, datos: { nombre?: string; activa?: boolean; campos?: string[] }) =>
  pedir(supabase.from('categorias').update(datos).eq('id', id));
