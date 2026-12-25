import { sinAcentos } from '../lib/formato';
import { ErrorApp, pedir, supabase } from '../lib/supabase';

export interface Dato { nombre: string; valor: string }
export interface Producto {
  id: string; codigo: string; nombre: string; variante: string; detalles: Dato[]; descripcion: string;
  precio: number; costo: number; existencia: number; existencia_minima: number; existencia_baja: boolean;
  codigo_fabricante: string | null; categoria_id: number | null; foto_key: string | null; activo: boolean;
  version_etiqueta: number; etiqueta_pendiente: boolean; creado_en: string;
  categorias: { nombre: string } | null;
}
export interface DatosProducto {
  nombre: string; variante: string; detalles: Dato[]; descripcion: string; precio: number; categoria_id: number | null;
  foto_key: string | null; existencia_minima: number; codigo_fabricante: string | null;
}
export interface Filtros { texto: string; categoria: string; existencia: string; etiqueta: string; estado: string }

const CAMPOS = 'id,codigo,nombre,variante,detalles,descripcion,precio,costo,existencia,existencia_minima,existencia_baja,codigo_fabricante,categoria_id,foto_key,activo,version_etiqueta,etiqueta_pendiente,creado_en,categorias(nombre)';
const ES_CODIGO = /^[0-9A-Za-z-]{4,32}$/;
export const POR_PAGINA = 25;

const conFoto = (k: string) => `/fotos/${k}`;
export const urlFoto = (p: { foto_key: string | null }) => (p.foto_key ? conFoto(p.foto_key) : null);
export const nombreCompleto = (p: { nombre: string; variante: string }) => (p.variante ? `${p.nombre}, ${p.variante}` : p.nombre);

// Productos capturados antes de separar los datos: su variante se conserva como un solo dato.
export const datosDe = (p: { detalles: Dato[]; variante: string }): Dato[] =>
  p.detalles.length || !p.variante ? p.detalles : [{ nombre: 'Variante', valor: p.variante }];

const palabras = (t: string) => sinAcentos(t).split(/\s+/).filter(Boolean).slice(0, 6)
  .map((p) => `%${p.replace(/[\\%_]/g, '\\$&')}%`);

export async function porCodigo(texto: string): Promise<Producto | null> {
  const t = texto.trim();
  if (!ES_CODIGO.test(t)) return null;
  const filas = await pedir<Producto[]>(
    supabase.from('productos').select(CAMPOS).eq('activo', true).or(`codigo.eq.${t},codigo_fabricante.eq.${t}`).limit(1),
  );
  return filas[0] ?? null;
}

export function porNombre(texto: string, limite = 8): Promise<Producto[]> {
  let q = supabase.from('productos').select(CAMPOS).eq('activo', true);
  for (const p of palabras(texto)) q = q.ilike('busqueda', p);
  return pedir<Producto[]>(q.order('nombre').order('variante').limit(limite));
}

// Otro producto activo con el mismo nombre y los mismos datos.
export async function buscarIgual(nombre: string, variante: string, menos?: string): Promise<Producto | null> {
  const filas = await pedir<Producto[]>(supabase.from('productos').select(CAMPOS).eq('activo', true).eq('busqueda', sinAcentos(`${nombre} ${variante}`)).limit(2));
  return filas.find((p) => p.id !== menos) ?? null;
}

export const porId = (id: string) => pedir<Producto>(supabase.from('productos').select(CAMPOS).eq('id', id).single());
export const porIds = (ids: string[]) => pedir<Producto[]>(supabase.from('productos').select(CAMPOS).in('id', ids));

function consulta(f: Filtros, contar: boolean) {
  let q = supabase.from('productos').select(CAMPOS, contar ? { count: 'exact' } : undefined).eq('activo', f.estado !== 'bajas');
  const t = f.texto.trim();
  if (/^\d{8,}$/.test(t)) q = q.or(`codigo.eq.${t},codigo_fabricante.eq.${t}`);
  else for (const p of palabras(t)) q = q.ilike('busqueda', p);
  if (f.categoria === 'ninguna') q = q.is('categoria_id', null);
  else if (f.categoria) q = q.eq('categoria_id', Number(f.categoria));
  if (f.existencia === 'baja') q = q.eq('existencia_baja', true);
  if (f.existencia === 'cero') q = q.eq('existencia', 0);
  if (f.etiqueta) q = q.eq('etiqueta_pendiente', f.etiqueta === 'pendiente');
  if (f.etiqueta === 'pendiente') q = q.is('codigo_fabricante', null);
  return q.order('creado_en', { ascending: false }).order('id');
}

export async function listar(f: Filtros, pagina: number): Promise<{ filas: Producto[]; total: number }> {
  let total = 0;
  const filas = await pedir<Producto[]>(
    consulta(f, true).range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1).then((r) => {
      total = r.count ?? 0;
      // Página fuera de rango: es una lista vacía, no un error.
      return r.status === 416 ? { ...r, data: [], error: null } : r;
    }),
  );
  return { filas, total };
}

export async function listarTodo(f: Filtros): Promise<Producto[]> {
  const todo: Producto[] = [];
  for (let i = 0; ; i += 500) {
    const filas = await pedir<Producto[]>(consulta(f, false).range(i, i + 499));
    todo.push(...filas);
    if (filas.length < 500) return todo;
  }
}

// Si un intento anterior sí alcanzó a crearlo, se actualiza en lugar de duplicarlo.
export async function crear(id: string, datos: DatosProducto): Promise<Producto> {
  try {
    await pedir(supabase.from('productos').insert({ id, ...datos }));
  } catch (e) {
    if (!(e instanceof ErrorApp && e.codigo === '23505' && e.message.includes('productos_pkey'))) throw e;
    await pedir(supabase.from('productos').update(datos).eq('id', id));
  }
  return porId(id);
}
export const actualizar = (id: string, datos: Partial<DatosProducto> & { activo?: boolean }) =>
  pedir(supabase.from('productos').update(datos).eq('id', id));
