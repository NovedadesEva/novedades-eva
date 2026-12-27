import { SUPABASE_KEY, SUPABASE_URL } from '../src/config';

export interface Objeto {
  body: ReadableStream;
  httpEtag: string;
  httpMetadata?: { contentType?: string };
}
export interface Env {
  FOTOS: {
    get(clave: string): Promise<Objeto | null>;
    put(clave: string, datos: ArrayBuffer, op: { httpMetadata: { contentType: string } }): Promise<unknown>;
  };
  LIMITE?: { limit(op: { key: string }): Promise<{ success: boolean }> };
  // Secreto de Cloudflare: permite crear cuentas. Sin él, lo demás funciona igual.
  SUPABASE_SECRETA?: string;
  // Solo para pruebas locales (.dev.vars).
  SUPABASE_URL?: string;
}
export interface PerfilActivo { id: string; rol: 'admin' | 'empleado'; activo: boolean }

export const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
export const ES_UUID = new RegExp(`^${UUID}$`);
export const error = (mensaje: string, status: number) => Response.json({ error: mensaje }, { status });

// Supabase valida la firma del token; aquí solo se lee de quién dice ser para pedir su perfil.
// Sin "id" devuelve el propio, y solo si está activo. Con "id", el de esa persona.
export async function leerPerfil(req: Request, env: Env, id?: string): Promise<PerfilActivo | null> {
  const autorizacion = req.headers.get('authorization') ?? '';
  if (!autorizacion.startsWith('Bearer ')) return null;
  let sub: unknown;
  try {
    const cuerpo = autorizacion.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    sub = JSON.parse(atob(cuerpo)).sub;
  } catch {
    return null;
  }
  if (typeof sub !== 'string' || !ES_UUID.test(sub)) return null;
  const r = await fetch(`${env.SUPABASE_URL ?? SUPABASE_URL}/rest/v1/perfiles?select=id,rol,activo&id=eq.${id ?? sub}`, {
    headers: { apikey: SUPABASE_KEY, authorization: autorizacion },
  });
  if (!r.ok) return null;
  const perfil = ((await r.json()) as PerfilActivo[])[0] ?? null;
  return id || perfil?.activo ? perfil : null;
}
