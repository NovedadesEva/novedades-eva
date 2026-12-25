import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Etiqueta } from '../componentes/Etiqueta';
import { FormProducto, VACIO, type Entrega } from '../componentes/FormProducto';
import { Encabezado } from '../componentes/Marco';
import { Aviso, Renglon } from '../componentes/ui';
import { margen } from '../lib/avisos';
import { dinero, fecha } from '../lib/formato';
import { useConsulta } from '../lib/ganchos';
import { useSesion } from '../lib/sesion';
import { mensaje } from '../lib/supabase';
import { subirFoto } from '../servicios/fotos';
import { listarMovimientos, NOMBRE_TIPO } from '../servicios/inventario';
import { actualizar, datosDe, porId, urlFoto } from '../servicios/productos';

export default function ProductoEditar() {
  const { id = '' } = useParams();
  const { esAdmin } = useSesion();
  const { datos: p, error: noCarga, recargar } = useConsulta(() => porId(id), [id]);
  const movimientos = useConsulta(() => listarMovimientos({ producto: id }, 8), [id]);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [bien, setBien] = useState('');

  async function correr(fn: () => Promise<unknown>, exito: string) {
    setOcupado(true);
    setError('');
    setBien('');
    try {
      await fn();
      setBien(exito);
      recargar();
      window.dispatchEvent(new Event('etiquetas'));
    } catch (e) {
      setError(mensaje(e));
    } finally {
      setOcupado(false);
    }
  }
  if (!p || p.id !== id) return <><Encabezado titulo="Producto" /><section className="contenido"><Aviso>{noCarga}</Aviso></section></>;

  const guardar = (e: Entrega) => correr(async () => {
    const foto = e.foto ? { foto_key: await subirFoto(p.id, e.foto) } : {};
    await actualizar(p.id, { ...e.datos, ...foto });
  }, 'Cambios guardados.');
  function cambiarEstado() {
    if (p!.activo && !window.confirm(`¿Dar de baja "${p!.nombre}"? Ya no se podrá vender. Su historial se conserva.`)) return;
    void correr(() => actualizar(p!.id, { activo: !p!.activo }), p!.activo ? 'Producto dado de baja.' : 'Producto reactivado.');
  }
  return (
    <>
      <Encabezado titulo={p.nombre}>
        <Link className="boton" to="/productos">Volver</Link>
        <Link className="boton" to={`/productos/nuevo?de=${p.id}`}>Duplicar</Link>
      </Encabezado>
      <div className="con-panel">
        <section className="contenido">
          {!p.activo && <Aviso tipo="nota">Este producto está dado de baja.</Aviso>}
          <Aviso tipo="bien">{bien}</Aviso>
          <FormProducto key={`${p.id}-${p.foto_key}`} foto={urlFoto(p)} alta={false} actual={p} ocupado={ocupado} error={error} guardar={guardar}
            inicio={{ ...VACIO, nombre: p.nombre, detalles: datosDe(p), descripcion: p.descripcion, precio: p.precio.toFixed(2), categoria: String(p.categoria_id ?? ''), minima: String(p.existencia_minima), fabricante: p.codigo_fabricante ?? '' }}>
            {esAdmin && <button type="button" className="boton grande" disabled={ocupado} onClick={cambiarEstado}>{p.activo ? 'Dar de baja' : 'Reactivar'}</button>}
          </FormProducto>
        </section>
        <aside className="panel">
          <div className="grupo">
            <Etiqueta p={p} />
            <div className="lista">
              <Renglon a="Código" b={p.codigo} />
              <Renglon a="Existencia" b={`${p.existencia} piezas`} clase={p.existencia_baja ? 'rojo' : ''} />
              <Renglon a="Costo promedio" b={dinero(p.costo)} />
              {p.costo > 0 && <Renglon a="Queda por pieza" b={`${dinero(p.precio - p.costo)}, ${margen(p.precio, p.costo).toFixed(0)}%`} clase={p.precio <= p.costo ? 'rojo' : ''} />}
            </div>
          </div>
          <div className="grupo">
            <h2>Últimos movimientos</h2>
            {movimientos.datos?.map((m) => (
              <Renglon key={m.id} a={<>{NOMBRE_TIPO[m.tipo]}<small>{fecha(m.creado_en)}</small></>} b={m.cantidad > 0 ? `+${m.cantidad}` : `−${-m.cantidad}`} />
            ))}
            {movimientos.datos?.length === 0 && <span className="tenue">Sin movimientos.</span>}
          </div>
        </aside>
      </div>
    </>
  );
}
