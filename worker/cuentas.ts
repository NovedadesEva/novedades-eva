import { SUPABASE_URL } from '../src/config';
import { ES_UUID, error, leerPerfil, type Env } from './comun';

// Cuentas de usuario. Solo aquí se crean contraseñas: el navegador nunca las propone.
// La clave secreta vive en Cloudflare (SUPABASE_SECRETA), jamás en el código.

const MAXIMO_CUENTAS = 50;
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Sin 0/o, 1/l/i: se dictan y se copian a mano sin confundirse.
const LETRAS = 'abcdefghjkmnpqrstuvwxyz23456789';

function nuevaClave(): string {
  let clave = '';
  while (clave.length < 12) {
    // Se descartan los bytes que sobran para que todas las letras salgan con la misma probabilidad.
    for (const b of crypto.getRandomValues(new Uint8Array(24))) {
      if (b < 248 && clave.length < 12) clave += LETRAS[b % LETRAS.length];
    }
  }
  return clave.match(/.{4}/g)!.join('-');
}

const admin = (env: Env, ruta: string, metodo: string, cuerpo?: unknown) =>
  fetch(`${env.SUPABASE_URL ?? SUPABASE_URL}/auth/v1/admin/users${ruta}`, {
    method: metodo,
    headers: { apikey: env.SUPABASE_SECRETA!, 'content-type': 'application/json' },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });

async function fallo(r: Response, mensaje: string): Promise<Response> {
  console.error('Supabase', r.status, await r.text());
  return error(r.status === 401 || r.status === 403 ? 'La clave secreta de Supabase no es válida. Avisa a quien administra el sistema.' : mensaje, 502);
}

// Cualquiera puede pedir su cuenta, pero nace sin activar: no ve nada hasta que un administrador la acepta.
async function crear(req: Request, env: Env): Promise<Response> {
  const ip = req.headers.get('cf-connecting-ip') ?? 'local';
  if (env.LIMITE && !(await env.LIMITE.limit({ key: ip })).success) return error('Demasiados intentos. Espera un minuto.', 429);

  const d = (await req.json().catch(() => null)) as { nombre?: unknown; correo?: unknown } | null;
  const nombre = typeof d?.nombre === 'string' ? d.nombre.trim().replace(/\s+/g, ' ') : '';
  const correo = typeof d?.correo === 'string' ? d.correo.trim().toLowerCase() : '';
  if (!nombre || nombre.length > 60) return error('Escribe tu nombre.', 400);
  if (correo.length > 120 || !CORREO.test(correo)) return error('Revisa el correo.', 400);

  const lista = await admin(env, '?page=1&per_page=1', 'GET');
  if (!lista.ok) return fallo(lista, 'No se pudo crear la cuenta.');
  if (Number(lista.headers.get('x-total-count')) >= MAXIMO_CUENTAS) return error('Ya no caben más cuentas. Pide a un administrador que elimine las que no se usan.', 409);

  const clave = nuevaClave();
  const r = await admin(env, '', 'POST', { email: correo, password: clave, email_confirm: true, user_metadata: { nombre } });
  if (r.status === 422) return error('Ese correo ya tiene cuenta. Si no tienes la contraseña, pide a un administrador que genere otra.', 409);
  if (!r.ok) return fallo(r, 'No se pudo crear la cuenta.');
  return Response.json({ clave }, { status: 201 });
}

// Cada quien genera la suya; un administrador, la de cualquiera.
async function regenerar(req: Request, env: Env, id: string): Promise<Response> {
  const yo = await leerPerfil(req, env);
  if (!yo) return error('Tu sesión venció. Vuelve a entrar.', 401);
  if (yo.id !== id && yo.rol !== 'admin') return error('No tienes permiso para hacer esto.', 403);
  const clave = nuevaClave();
  const r = await admin(env, `/${id}`, 'PUT', { password: clave });
  if (r.status === 404) return error('Esa cuenta ya no existe.', 404);
  if (!r.ok) return fallo(r, 'No se pudo cambiar la contraseña.');
  return Response.json({ clave });
}

async function eliminar(req: Request, env: Env, id: string): Promise<Response> {
  const yo = await leerPerfil(req, env);
  if (yo?.rol !== 'admin') return error('No tienes permiso para hacer esto.', 403);
  const otro = await leerPerfil(req, env, id);
  if (!otro) return error('Esa cuenta ya no existe.', 404);
  if (otro.activo) return error('Desactiva la cuenta antes de eliminarla.', 409);
  const r = await admin(env, `/${id}`, 'DELETE');
  // La base no deja borrar a quien ya vendió o movió inventario.
  if (r.status >= 500) return error('Esa persona ya tiene movimientos registrados. Déjala desactivada para conservar su historial.', 409);
  if (!r.ok && r.status !== 404) return fallo(r, 'No se pudo eliminar la cuenta.');
  return Response.json({ listo: true });
}

export async function cuentas(req: Request, url: URL, env: Env): Promise<Response> {
  const [id, accion, ...resto] = url.pathname.slice('/api/cuentas'.length).split('/').slice(1);
  const ruta = !id ? 'crear' : !ES_UUID.test(id) || resto.length ? '' : accion === 'clave' && req.method === 'POST' ? 'clave' : !accion && req.method === 'DELETE' ? 'eliminar' : '';
  if (!ruta || (ruta === 'crear' && req.method !== 'POST')) return error('No existe', 404);
  // JSON obligatorio: así otra página web no puede mandar el formulario por su cuenta.
  if (!req.headers.get('content-type')?.startsWith('application/json')) return error('Solicitud inválida', 415);
  if (!env.SUPABASE_SECRETA) return error('Falta configurar las cuentas en Cloudflare (SUPABASE_SECRETA).', 503);
  const r = await (ruta === 'crear' ? crear(req, env) : ruta === 'clave' ? regenerar(req, env, id) : eliminar(req, env, id));
  r.headers.set('cache-control', 'no-store');
  return r;
}
