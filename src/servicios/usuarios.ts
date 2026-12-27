import type { Perfil } from '../lib/sesion';
import { ErrorApp, pedir, supabase } from '../lib/supabase';

export const listarUsuarios = () => pedir<Perfil[]>(supabase.from('perfiles').select('id,nombre,rol,activo').order('activo').order('nombre'));
export const cambiarUsuario = (id: string, datos: Partial<Pick<Perfil, 'nombre' | 'rol' | 'activo'>>) =>
  pedir(supabase.from('perfiles').update(datos).eq('id', id));

// Las cuentas y contraseñas las maneja el servidor (worker/cuentas.ts).
async function servidor(ruta: string, method: string, cuerpo?: unknown): Promise<{ clave?: string }> {
  const { data } = await supabase.auth.getSession();
  let r: Response;
  try {
    r = await fetch(`/api/cuentas${ruta}`, {
      method,
      headers: { 'content-type': 'application/json', ...(data.session ? { authorization: `Bearer ${data.session.access_token}` } : {}) },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    });
  } catch {
    throw new ErrorApp('No hay conexión con el servidor.');
  }
  const d = (await r.json().catch(() => ({}))) as { clave?: string; error?: string };
  if (!r.ok) throw new ErrorApp(d.error ?? 'Error del servidor.');
  return d;
}
async function conClave(p: Promise<{ clave?: string }>): Promise<string> {
  const { clave } = await p;
  if (!clave) throw new ErrorApp('Error del servidor.');
  return clave;
}
export const crearCuenta = (nombre: string, correo: string) => conClave(servidor('', 'POST', { nombre, correo }));
export const generarClave = (id: string) => conClave(servidor(`/${id}/clave`, 'POST'));
export const eliminarCuenta = (id: string) => servidor(`/${id}`, 'DELETE');
