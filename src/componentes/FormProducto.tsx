import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { centavos, dinero, leerDinero, leerEntero } from '../lib/formato';
import { useConsulta } from '../lib/ganchos';
import { listarCategorias } from '../servicios/categorias';
import type { Dato, DatosProducto } from '../servicios/productos';
import { CampoFoto } from './CampoFoto';
import { CamposDatos, ordenarDatos } from './CamposDatos';
import { Aviso, Campo } from './ui';

export interface Borrador {
  nombre: string; detalles: Dato[]; descripcion: string; precio: string; categoria: string;
  minima: string; fabricante: string; inicial: string; costo: string;
}
export const VACIO: Borrador = { nombre: '', detalles: [], descripcion: '', precio: '', categoria: '', minima: '3', fabricante: '', inicial: '0', costo: '' };

export interface Entrega { datos: Omit<DatosProducto, 'foto_key'>; foto: Blob | null; inicial: number; costo: number }

export function FormProducto({ inicio, foto: fotoActual, alta, original = null, costo: costoActual, ocupado, error, guardar, children }: {
  inicio: Borrador; foto: string | null; alta: boolean; ocupado: boolean; error: string;
  // Variante del producto que se está duplicando: la copia debe ser distinta.
  original?: string | null;
  costo?: number;
  guardar: (e: Entrega) => void; children?: ReactNode;
}) {
  const [b, setB] = useState(inicio);
  const [foto, setFoto] = useState<Blob | null>(null);
  const [falta, setFalta] = useState('');
  const [sinLlenar, setSinLlenar] = useState<string[]>([]);
  const { datos: categorias, error: sinCategorias } = useConsulta(listarCategorias, []);
  const sugeridos = categorias?.find((c) => String(c.id) === b.categoria)?.campos ?? [];
  const clave = sugeridos.join('|');
  type Texto = Exclude<keyof Borrador, 'detalles'>;
  const poner = (k: Texto) => (e: { target: { value: string } }) => setB((x) => ({ ...x, [k]: e.target.value }));

  // Al cambiar de categoría aparecen sus datos, sin perder lo ya escrito.
  useEffect(() => {
    if (!categorias) return;
    setB((x) => ({ ...x, detalles: ordenarDatos(x.detalles, clave ? clave.split('|') : []) }));
    setSinLlenar([]);
  }, [categorias, clave]);

  const precio = leerDinero(b.precio);
  const costo = alta ? (b.costo.trim() ? leerDinero(b.costo) : null) : costoActual || null;
  const ganancia = precio !== null && costo ? (centavos(precio) - centavos(costo)) / 100 : null;

  function enviar(aunqueFalte: boolean) {
    const minima = leerEntero(b.minima);
    const inicial = alta ? leerEntero(b.inicial || '0') : 0;
    const fabricante = b.fabricante.trim();
    const detalles = b.detalles.map((d) => ({ nombre: d.nombre, valor: d.valor.trim() })).filter((d) => d.valor);
    const variante = detalles.map((d) => d.valor).join(', ');
    const problema =
      !b.nombre.trim() ? 'Escribe el nombre.'
      : variante.length > 120 ? 'Los datos del producto son muy largos. Resúmelos y deja lo demás en la descripción.'
      : original !== null && variante === original ? 'Es igual al producto original. Cambia al menos un dato, como el color o la talla.'
      : precio === null ? 'Revisa el precio de venta.'
      : minima === null ? 'Revisa la existencia mínima.'
      : inicial === null ? 'Revisa la existencia inicial.'
      : alta && b.costo.trim() && costo === null ? 'Revisa el costo por pieza.'
      : alta && inicial > 0 && costo === null ? 'Escribe el costo por pieza de la existencia inicial.'
      : fabricante && !/^[0-9A-Za-z-]{4,32}$/.test(fabricante) ? 'El código de fábrica solo lleva letras, números y guiones (4 a 32).'
      : '';
    setFalta(problema);
    setSinLlenar([]);
    if (problema || precio === null || minima === null || inicial === null) return;
    const vacios = b.detalles.filter((d) => !d.valor.trim()).map((d) => d.nombre);
    if (vacios.length && !aunqueFalte) return setSinLlenar(vacios);
    guardar({
      datos: {
        nombre: b.nombre.trim(), variante, detalles, descripcion: b.descripcion.trim(), precio,
        categoria_id: b.categoria ? Number(b.categoria) : null, existencia_minima: minima, codigo_fabricante: fabricante || null,
      },
      foto, inicial, costo: costo ?? 0,
    });
  }

  return (
    // Enter no guarda: la pistola manda Enter al leer el código de fábrica.
    <form className="formulario" onSubmit={(e: FormEvent) => { e.preventDefault(); enviar(false); }}
      onKeyDown={(e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault(); }}>
      <fieldset disabled={ocupado}>
        <CampoFoto actual={fotoActual} cambiar={setFoto} />
        <Campo etiqueta="Nombre" value={b.nombre} onChange={poner('nombre')} maxLength={120} autoFocus={alta && !inicio.nombre}
          duda={'Qué es, sin color ni talla: "Playera básica", "Taza de cerámica". Lo que cambia entre uno y otro va en los datos del producto.'} />
        <Campo etiqueta="Categoría">{(id) => (
          <select id={id} value={b.categoria} onChange={poner('categoria')}>
            <option value="">Sin categoría</option>
            {categorias?.filter((c) => c.activa || String(c.id) === b.categoria).map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        )}</Campo>
        <CamposDatos datos={b.detalles} sugeridos={sugeridos} hayCategoria={!!b.categoria} cambiar={(detalles) => { setSinLlenar([]); setB((x) => ({ ...x, detalles })); }} />
        <div className="dos">
          <Campo etiqueta="Precio de venta" inputMode="decimal" value={b.precio} onChange={poner('precio')}
            duda="Lo que paga el cliente en caja por una pieza." />
          {alta && <Campo etiqueta="Costo por pieza" inputMode="decimal" value={b.costo} onChange={poner('costo')}
            duda="Lo que la tienda le pagó al proveedor por una pieza. El cliente no lo ve. Si compraste una caja de 12 en $216, el costo es $18. Se guarda junto con la existencia inicial; si todavía no hay piezas, se captura al registrar la compra en Inventario." />}
        </div>
        {ganancia !== null && precio !== null && (
          <p className={ganancia > 0 ? 'tenue' : 'rojo'} role="status">
            {ganancia > 0 ? `Por cada pieza quedan ${dinero(ganancia)}, el ${((ganancia / precio) * 100).toFixed(0)}% del precio.`
              : ganancia === 0 ? 'Se vende a lo mismo que cuesta: no queda ganancia.' : `Se pierden ${dinero(-ganancia)} por pieza.`}
          </p>
        )}
        <div className="dos">
          {alta && <Campo etiqueta="Existencia inicial" inputMode="numeric" value={b.inicial} onChange={poner('inicial')}
            duda="Cuántas piezas hay hoy en la tienda. Lo que llegue después se registra en Inventario." />}
          <Campo etiqueta="Existencia mínima" inputMode="numeric" value={b.minima} onChange={poner('minima')}
            duda="Cuando queden estas piezas o menos, el producto se marca en rojo para que lo resurtas." />
        </div>
        {alta && costo !== null && leerEntero(b.inicial || '0') === 0 && (
          <Aviso tipo="nota">Sin existencia inicial, el costo no se guarda. Captúralo en Inventario cuando llegue la compra.</Aviso>
        )}
        <Campo etiqueta="Código de fábrica (opcional)" value={b.fabricante} onChange={poner('fabricante')} autoComplete="off"
          duda="Si el empaque ya trae código de barras, escanéalo aquí y no necesitará etiqueta. Si no trae, déjalo vacío: el sistema genera uno." />
        <Campo etiqueta="Descripción (opcional)">{(id) => <textarea id={id} rows={2} value={b.descripcion} onChange={poner('descripcion')} />}</Campo>
      </fieldset>
      <Aviso>{falta || error || sinCategorias}</Aviso>
      {sinLlenar.length > 0 && (
        <div className="aviso nota" role="alert">
          <span>Falta: <b>{sinLlenar.join(', ')}</b>. Llénalo arriba si aplica a este producto.</span>
          <button type="button" className="boton" disabled={ocupado} onClick={() => enviar(true)}>No aplica, guardar así</button>
        </div>
      )}
      <div className="acciones">
        <button className="boton principal grande" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar producto'}</button>
        {children}
      </div>
    </form>
  );
}
