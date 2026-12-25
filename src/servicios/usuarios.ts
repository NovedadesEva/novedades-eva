import type { Perfil } from '../lib/sesion';
import { pedir, supabase } from '../lib/supabase';

export const listarUsuarios = () => pedir<Perfil[]>(supabase.from('perfiles').select('id,nombre,rol,activo').order('nombre'));
export const cambiarUsuario = (id: string, datos: Partial<Pick<Perfil, 'nombre' | 'rol' | 'activo'>>) =>
  pedir(supabase.from('perfiles').update(datos).eq('id', id));
