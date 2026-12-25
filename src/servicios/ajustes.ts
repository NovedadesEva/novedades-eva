import { useConsulta } from '../lib/ganchos';
import { pedir, supabase } from '../lib/supabase';

export interface Ajustes { margen_minimo: number; dias_sin_venta: number }
const POR_DEFECTO: Ajustes = { margen_minimo: 15, dias_sin_venta: 60 };

export const leerAjustes = () => pedir<Ajustes>(supabase.from('ajustes').select('margen_minimo,dias_sin_venta').single());
export const guardarAjustes = (a: Ajustes) => pedir(supabase.from('ajustes').update(a).eq('id', true));

// Si no se pueden leer, los avisos siguen funcionando con los valores de fábrica.
export const useAjustes = () => useConsulta(leerAjustes, []).datos ?? POR_DEFECTO;
