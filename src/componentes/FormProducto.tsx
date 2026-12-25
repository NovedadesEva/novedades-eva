import { useState, type FormEvent, type ReactNode } from 'react';
import { leerDinero, leerEntero } from '../lib/formato';
import { useConsulta } from '../lib/ganchos';
import { listarCategorias } from '../servicios/categorias';
import type { DatosProducto } from '../servicios/productos';
import { CampoFoto } from './CampoFoto';
import { Aviso, Campo } from './ui';

export interface Borrador {
  nombre: string; variante: string; descripcion: string; precio: string; categoria: string;
  minima: string; fabricante: string; inicial: string; costo: string;
}
export const VACIO: Borrador = { nombre: '', variante: '', descripcion: '', precio: '', categoria: '', minima: '3', fabricante: '', inicial: '0', costo: '' };

export interface Entrega { datos: Omit<DatosProducto, 'foto_key'>; foto: Blob | null; inicial: number; costo: number }

export function FormProducto({ inicio, foto: fotoActual, alta, ocupado, error, guardar, children }: {
  inicio: Borrador; foto: string | null; alta: boolean; ocupado: boolean; error: string;
  guardar: (e: Entrega) => void; children?: ReactNode;
}) {
  const [b, setB] = useState(inicio);
  const [foto, setFoto] = useState<Blob | null>(null);
  const [falta, setFalta] = useState('');
  const { datos: categorias } = useConsulta(listarCategorias, []);
  const poner = (k: keyof Borrador) => (e: { target: { value: string } }) => setB((x) => ({ ...x, [k]: e.target.value }));

  function enviar(e: FormEvent) {
    e.preventDefault();
    const precio = leerDinero(b.precio);
    const minima = leerEntero(b.minima);
    const inicial = alta ? leerEntero(b.inicial || '0') : 0;
    const costo = b.costo.trim() ? leerDinero(b.costo) : null;
    const fabricante = b.fabricante.trim();
    const problema =
      !b.nombre.trim() ? 'Escribe el nombre.'
      : precio === null ? 'Revisa el precio de venta.'
      : minima === null ? 'Revisa la existencia mínima.'
      : inicial === null ? 'Revisa la existencia inicial.'
      : alta && inicial > 0 && costo === null ? 'Escribe el costo por pieza de la existencia inicial.'
      : fabricante && !/^[0-9A-Za-z-]{4,32}$/.test(fabricante) ? 'El código de fábrica solo lleva letras, números y guiones (4 a 32).'
      : '';
    setFalta(problema);
    if (problema || precio === null || minima === null || inicial === null) return;
    guardar({
      datos: {
        nombre: b.nombre.trim(), variante: b.variante.trim(), descripcion: b.descripcion.trim(), precio,
        categoria_id: b.categoria ? Number(b.categoria) : null, existencia_minima: minima, codigo_fabricante: fabricante || null,
      },
      foto, inicial, costo: costo ?? 0,
    });
  }

  return (
    // Enter no guarda: la pistola manda Enter al leer el código de fábrica.
    <form className="formulario" onSubmit={enviar} onKeyDown={(e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault(); }}>
      <fieldset disabled={ocupado}>
        <CampoFoto actual={fotoActual} cambiar={setFoto} />
        <Campo etiqueta="Nombre" value={b.nombre} onChange={poner('nombre')} maxLength={120} autoFocus={alta} />
        <div className="dos">
          <Campo etiqueta="Color, talla o medida" value={b.variante} onChange={poner('variante')} maxLength={60} />
          <Campo etiqueta="Categoría">{(id) => (
            <select id={id} value={b.categoria} onChange={poner('categoria')}>
              <option value="">Sin categoría</option>
              {categorias?.filter((c) => c.activa || String(c.id) === b.categoria).map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          )}</Campo>
        </div>
        <div className="dos">
          <Campo etiqueta="Precio de venta" inputMode="decimal" value={b.precio} onChange={poner('precio')} />
          <Campo etiqueta="Existencia mínima" inputMode="numeric" value={b.minima} onChange={poner('minima')} ayuda="Avisa al llegar a esta cantidad." />
        </div>
        {alta && (
          <div className="dos">
            <Campo etiqueta="Existencia inicial" inputMode="numeric" value={b.inicial} onChange={poner('inicial')} />
            <Campo etiqueta="Costo por pieza" inputMode="decimal" value={b.costo} onChange={poner('costo')} ayuda="Solo si hay existencia inicial." />
          </div>
        )}
        <Campo etiqueta="Código de fábrica (si ya trae)" value={b.fabricante} onChange={poner('fabricante')} autoComplete="off" />
        <Campo etiqueta="Descripción (opcional)">{(id) => <textarea id={id} rows={2} value={b.descripcion} onChange={poner('descripcion')} />}</Campo>
      </fieldset>
      <Aviso>{falta || error}</Aviso>
      <div className="acciones">
        <button className="boton principal grande" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar producto'}</button>
        {children}
      </div>
    </form>
  );
}
