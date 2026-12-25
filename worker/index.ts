import { SUPABASE_KEY, SUPABASE_URL } from '../src/config';

interface Objeto {
  body: ReadableStream;
  httpEtag: string;
  httpMetadata?: { contentType?: string };
}
interface Env {
  FOTOS: {
    get(clave: string): Promise<Objeto | null>;
    put(clave: string, datos: ArrayBuffer, op: { httpMetadata: { contentType: string } }): Promise<unknown>;
  };
  // Solo para pruebas locales (.dev.vars).
  SUPABASE_URL?: string;
}

const MAXIMO = 1024 * 1024;
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const ES_UUID = new RegExp(`^${UUID}$`);
const ES_CLAVE = new RegExp(`^productos/${UUID}/${UUID}\\.(webp|jpg)$`);

const error = (mensaje: string, status: number) => Response.json({ error: mensaje }, { status });

// Supabase valida la firma del token; aquí solo se lee de quién dice ser para pedir su perfil.
async function estaActivo(autorizacion: string, env: Env): Promise<boolean> {
  let sub: unknown;
  try {
    const cuerpo = autorizacion.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    sub = JSON.parse(atob(cuerpo)).sub;
  } catch {
    return false;
  }
  if (typeof sub !== 'string' || !ES_UUID.test(sub)) return false;
  const r = await fetch(`${env.SUPABASE_URL ?? SUPABASE_URL}/rest/v1/perfiles?select=activo&id=eq.${sub}`, {
    headers: { apikey: SUPABASE_KEY, authorization: autorizacion },
  });
  if (!r.ok) return false;
  const filas = (await r.json()) as { activo: boolean }[];
  return filas[0]?.activo === true;
}

function tipoReal(datos: ArrayBuffer): 'webp' | 'jpg' | null {
  const b = new Uint8Array(datos.slice(0, 12));
  const texto = String.fromCharCode(...b);
  if (texto.startsWith('RIFF') && texto.endsWith('WEBP')) return 'webp';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  return null;
}

async function subir(req: Request, url: URL, env: Env): Promise<Response> {
  const autorizacion = req.headers.get('authorization') ?? '';
  if (!autorizacion.startsWith('Bearer ') || !(await estaActivo(autorizacion, env))) return error('No autorizado', 401);

  const producto = url.searchParams.get('producto') ?? '';
  if (!ES_UUID.test(producto)) return error('Producto inválido', 400);
  const largo = Number(req.headers.get('content-length'));
  if (!largo || largo > MAXIMO) return error('La foto pesa demasiado', 413);

  const datos = await req.arrayBuffer();
  if (datos.byteLength > MAXIMO) return error('La foto pesa demasiado', 413);
  const tipo = tipoReal(datos);
  if (!tipo) return error('Solo se aceptan fotos WebP o JPEG', 415);

  const clave = `productos/${producto}/${crypto.randomUUID()}.${tipo}`;
  await env.FOTOS.put(clave, datos, { httpMetadata: { contentType: tipo === 'webp' ? 'image/webp' : 'image/jpeg' } });
  return Response.json({ foto_key: clave }, { status: 201 });
}

async function mostrar(url: URL, env: Env): Promise<Response> {
  const clave = url.pathname.slice('/fotos/'.length);
  if (!ES_CLAVE.test(clave)) return error('No existe', 404);
  const foto = await env.FOTOS.get(clave);
  if (!foto) return error('No existe', 404);
  return new Response(foto.body, {
    headers: {
      'content-type': foto.httpMetadata?.contentType ?? 'application/octet-stream',
      'cache-control': 'public, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
      etag: foto.httpEtag,
    },
  });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    try {
      if (url.pathname === '/api/fotos' && req.method === 'POST') return await subir(req, url, env);
      if (url.pathname.startsWith('/fotos/') && req.method === 'GET') return await mostrar(url, env);
    } catch (e) {
      console.error(e);
      return error('Error del servidor', 500);
    }
    return error('No existe', 404);
  },
};
