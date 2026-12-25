import { createClient } from '@supabase/supabase-js';
import { SUPABASE_KEY, SUPABASE_URL } from '../config';

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL ?? SUPABASE_URL, SUPABASE_KEY);

// incierto = no sabemos si el servidor alcanzó a guardar (se cayó la red a medio camino).
export class ErrorApp extends Error {
  constructor(mensaje: string, readonly incierto = false, readonly codigo = '') {
    super(mensaje);
  }
}

interface Respuesta<T> {
  data: T;
  error: { message: string; code?: string } | null;
  status: number;
}

function traducir(e: { message: string; code?: string }, status: number): ErrorApp {
  const codigo = e.code ?? '';
  const deLaBase = /^[0-9A-Z]{5}$/.test(codigo);
  if (!deLaBase && (status === 0 || status >= 500)) return new ErrorApp('No hay conexión con el servidor.', true);
  if (status === 401 || codigo.startsWith('PGRST30')) return new ErrorApp('Tu sesión venció. Vuelve a entrar.', false, codigo);
  if (codigo === '42501') return new ErrorApp('No tienes permiso para hacer esto.', false, codigo);
  if (codigo === '23505' && e.message.includes('codigo_fabricante')) return new ErrorApp('Ese código de fábrica ya lo tiene otro producto.', false, codigo);
  if (codigo === '23505' && e.message.includes('categorias')) return new ErrorApp('Esa categoría ya existe.', false, codigo);
  if (codigo === 'P0001' || codigo === '23505') return new ErrorApp(e.message, false, codigo);
  return new ErrorApp(`No se pudo completar. ${e.message}`, false, codigo);
}

export async function pedir<T>(consulta: PromiseLike<unknown>): Promise<T> {
  let r: Respuesta<T>;
  try {
    r = (await consulta) as Respuesta<T>;
  } catch {
    throw new ErrorApp('No hay conexión con el servidor.', true);
  }
  if (r.error) throw traducir(r.error, r.status);
  return r.data;
}

export const mensaje = (e: unknown) => (e instanceof Error ? e.message : 'Ocurrió un error inesperado.');
