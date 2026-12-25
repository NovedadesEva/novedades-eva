import { pedir, supabase } from '../lib/supabase';

export async function contarPendientes(): Promise<number> {
  let n = 0;
  await pedir(
    supabase.from('productos').select('id', { count: 'exact', head: true })
      .eq('activo', true).eq('etiqueta_pendiente', true).is('codigo_fabricante', null)
      .then((r) => { n = r.count ?? 0; return r; }),
  );
  return n;
}
export const registrarImpresion = (items: { id: string; version: number; cantidad: number }[]) =>
  pedir<number>(supabase.rpc('registrar_impresion', { p_items: items }));
