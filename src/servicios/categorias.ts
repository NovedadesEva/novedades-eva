import { pedir, supabase } from '../lib/supabase';

export interface Categoria { id: number; nombre: string; activa: boolean }

export const listarCategorias = () => pedir<Categoria[]>(supabase.from('categorias').select('id,nombre,activa').order('nombre'));
export const crearCategoria = (nombre: string) => pedir(supabase.from('categorias').insert({ nombre }));
export const cambiarCategoria = (id: number, datos: { nombre?: string; activa?: boolean }) =>
  pedir(supabase.from('categorias').update(datos).eq('id', id));
