import { supabase } from '../lib/supabase';

export async function subirFoto(producto: string, foto: Blob): Promise<string> {
  const { data } = await supabase.auth.getSession();
  let r: Response;
  try {
    r = await fetch(`/api/fotos?producto=${producto}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${data.session?.access_token ?? ''}`, 'content-type': foto.type },
      body: foto,
    });
  } catch {
    throw new Error('No se pudo subir la foto. Revisa la conexión.');
  }
  const cuerpo = (await r.json().catch(() => ({}))) as { foto_key?: string; error?: string };
  if (!r.ok || !cuerpo.foto_key) throw new Error(`No se pudo subir la foto. ${cuerpo.error ?? ''}`.trim());
  return cuerpo.foto_key;
}
