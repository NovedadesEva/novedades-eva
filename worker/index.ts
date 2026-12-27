import { cuentas } from './cuentas';
import { ES_UUID, error, leerPerfil, UUID, type Env } from './comun';

const MAXIMO = 1024 * 1024;
const ES_CLAVE = new RegExp(`^productos/${UUID}/${UUID}\\.(webp|jpg)$`);

function tipoReal(datos: ArrayBuffer): 'webp' | 'jpg' | null {
  const b = new Uint8Array(datos.slice(0, 12));
  const texto = String.fromCharCode(...b);
  if (texto.startsWith('RIFF') && texto.endsWith('WEBP')) return 'webp';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  return null;
}

async function subir(req: Request, url: URL, env: Env): Promise<Response> {
  if (!(await leerPerfil(req, env))) return error('No autorizado', 401);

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
      if (url.pathname === '/api/cuentas' || url.pathname.startsWith('/api/cuentas/')) return await cuentas(req, url, env);
      if (url.pathname === '/api/fotos' && req.method === 'POST') return await subir(req, url, env);
      if (url.pathname.startsWith('/fotos/') && req.method === 'GET') return await mostrar(url, env);
    } catch (e) {
      console.error(e);
      return error('Error del servidor', 500);
    }
    return error('No existe', 404);
  },
};
