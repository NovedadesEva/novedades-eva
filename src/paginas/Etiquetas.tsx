import { useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { BuscadorEscaner } from '../componentes/BuscadorEscaner';
import { Etiqueta } from '../componentes/Etiqueta';
import { Encabezado } from '../componentes/Marco';
import { Aviso, Dialogo, Duda, NombreProducto, Renglon } from '../componentes/ui';
import { ETIQUETA } from '../config';
import { dinero, entero, leerEntero } from '../lib/formato';
import { useConsulta, useGuardado } from '../lib/ganchos';
import { mensaje } from '../lib/supabase';
import { registrarImpresion } from '../servicios/etiquetas';
import { listarTodo, type Producto } from '../servicios/productos';

const MAXIMO = 1000;
const sugeridas = (p: Producto) => String(Math.min(Math.max(p.existencia, 1), 200));

export default function Etiquetas() {
  const { datos, error: noCarga, cargando, recargar } = useConsulta(
    () => listarTodo({ texto: '', categoria: '', existencia: '', etiqueta: 'pendiente', estado: '' }), []);
  const [extras, setExtras] = useState<Producto[]>([]);
  const [fuera, setFuera] = useState<Set<string>>(new Set());
  const [copias, setCopias] = useState<Record<string, string>>({});
  const [conPrecio, setConPrecio] = useGuardado('eva:etiqueta-precio', true);
  // Lo que se mandó a imprimir, con la versión exacta que salió en papel.
  const [hoja, setHoja] = useState<{ p: Producto; n: number }[]>([]);
  const [confirmar, setConfirmar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [bien, setBien] = useState('');

  const pendientes = datos ?? [];
  const lista = [...extras.filter((x) => !pendientes.some((p) => p.id === x.id)), ...pendientes];
  const elegidos = lista.filter((p) => !fuera.has(p.id)).map((p) => ({ p, n: leerEntero(copias[p.id] ?? sugeridas(p)) }));
  const total = elegidos.reduce((a, e) => a + (e.n ?? 0), 0);

  const alternar = (ids: string[], incluir: boolean) => setFuera((f) => {
    const n = new Set(f);
    ids.forEach((id) => (incluir ? n.delete(id) : n.add(id)));
    return n;
  });
  function imprimir() {
    setBien('');
    if (elegidos.some((e) => !e.n)) return setError('Cada producto elegido necesita al menos una copia.');
    if (total > MAXIMO) return setError(`Imprime máximo ${entero(MAXIMO)} etiquetas a la vez.`);
    setError('');
    flushSync(() => setHoja(elegidos.map((e) => ({ p: e.p, n: e.n! }))));
    window.print();
    setConfirmar(true);
  }
  async function salieron() {
    setOcupado(true);
    setError('');
    try {
      const n = await registrarImpresion(hoja.map((h) => ({ id: h.p.id, version: h.p.version_etiqueta, cantidad: h.n })));
      setBien(`${entero(n)} ${n === 1 ? 'etiqueta registrada' : 'etiquetas registradas'}.`);
      setHoja([]);
      setExtras([]);
      setCopias({});
      setConfirmar(false);
      recargar();
      window.dispatchEvent(new Event('etiquetas'));
    } catch (e) {
      setError(mensaje(e));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <>
      <Encabezado titulo="Etiquetas por imprimir" />
      <div className="con-panel">
        <section className="contenido">
          <BuscadorEscaner etiqueta="Agregar otro producto para reimprimir" elegir={(p) => {
            setExtras((x) => (x.some((y) => y.id === p.id) ? x : [p, ...x]));
            alternar([p.id], true);
          }} />
          <Duda sobre="Etiquetas pendientes" rotulo={<h2>Etiquetas pendientes</h2>}>Aquí llegan solos los productos nuevos y los que cambiaron de nombre, datos o precio. Las copias sugeridas son las piezas que hay; cámbialas si no necesitas tantas. Los productos con código de fábrica no aparecen porque ya traen el suyo.</Duda>
          <Aviso>{noCarga || (!confirmar && error)}</Aviso>
          <Aviso tipo="bien">{bien}</Aviso>
          {lista.length > 0 ? (
            <div className="tabla" aria-busy={cargando}>
              <table>
                <thead><tr>
                  <th><input type="checkbox" aria-label="Elegir todos" checked={fuera.size === 0} onChange={(e) => alternar(lista.map((p) => p.id), e.target.checked)} /></th>
                  <th>Código</th><th>Producto</th><th className="num">Precio</th><th>Motivo</th><th>Copias</th>
                </tr></thead>
                <tbody>
                  {lista.map((p) => (
                    <tr key={p.id}>
                      <td><input type="checkbox" aria-label={`Incluir ${p.nombre} ${p.variante}`} checked={!fuera.has(p.id)} onChange={(e) => alternar([p.id], e.target.checked)} /></td>
                      <td>{p.codigo}</td><td><NombreProducto p={p} /></td><td className="num">{dinero(p.precio)}</td>
                      <td>{!p.etiqueta_pendiente ? 'Reimpresión' : p.version_etiqueta === 1 ? 'Producto nuevo' : 'Cambió la etiqueta'}</td>
                      <td><input className="corto" inputMode="numeric" aria-label={`Copias de ${p.nombre} ${p.variante}`} value={copias[p.id] ?? sugeridas(p)} onChange={(e) => setCopias((c) => ({ ...c, [p.id]: e.target.value }))} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : !cargando && !noCarga && <p className="vacio">No hay etiquetas pendientes.</p>}
        </section>
        <aside className="panel">
          <div className="grupo">
            <div className="renglon"><h2>Vista previa</h2><span className="tenue">{ETIQUETA.ancho} × {ETIQUETA.alto} mm</span></div>
            {elegidos[0] && <Etiqueta p={elegidos[0].p} conPrecio={conPrecio} />}
            <label className="casilla"><input type="checkbox" checked={conPrecio} onChange={(e) => setConPrecio(e.target.checked)} />Imprimir el precio</label>
          </div>
          <div className="grupo">
            <Renglon clase="fuerte" a="Total de etiquetas" b={entero(total)} />
            <button className="boton principal grande" disabled={!total} onClick={imprimir}>Imprimir</button>
          </div>
        </aside>
      </div>
      {confirmar && (
        <Dialogo titulo="¿Salieron bien las etiquetas?" cerrar={() => setConfirmar(false)} bloqueado={ocupado}>
          <p>Si algo falló o cancelaste la impresión, seguirán pendientes.</p>
          <Aviso>{error}</Aviso>
          <div className="acciones">
            <button className="boton principal grande" disabled={ocupado} onClick={salieron}>{ocupado ? 'Guardando…' : 'Sí, se imprimieron bien'}</button>
            <button className="boton grande" disabled={ocupado} onClick={() => { setConfirmar(false); setError(''); }}>No, hubo un error</button>
          </div>
        </Dialogo>
      )}
      {createPortal(
        <div className="hoja">
          <style>{`@page { size: ${ETIQUETA.ancho}mm ${ETIQUETA.alto}mm; margin: 0; } .hoja .etiqueta { width: ${ETIQUETA.ancho}mm; height: ${ETIQUETA.alto}mm; }`}</style>
          {hoja.flatMap((h) => Array.from({ length: h.n }, (_, i) => <Etiqueta key={`${h.p.id}-${i}`} p={h.p} conPrecio={conPrecio} />))}
        </div>, document.body)}
    </>
  );
}
