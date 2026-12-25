import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BuscadorEscaner } from '../componentes/BuscadorEscaner';
import { Encabezado } from '../componentes/Marco';
import { Aviso, Campo, Dialogo, NombreProducto, Pendiente, Renglon } from '../componentes/ui';
import { consejosCompra } from '../lib/avisos';
import { dinero, entero, fecha, leerDinero, leerEntero, sumar } from '../lib/formato';
import { useConsulta, useGuardado, useOperacion } from '../lib/ganchos';
import { usePerfil } from '../lib/sesion';
import { listarMovimientos, NOMBRE_TIPO, registrarMovimiento, type NuevoMovimiento, type Tipo } from '../servicios/inventario';
import { useAjustes } from '../servicios/ajustes';
import type { Producto } from '../servicios/productos';

interface Linea { id: string; codigo: string; nombre: string; variante: string; hay: number; cantidad: string; costo: string; precio?: number; costoAnterior?: number }
type Captura = 'compra' | 'merma' | 'ajuste';

export default function Inventario() {
  const [historial, setHistorial] = useState(false);
  return (
    <>
      <Encabezado titulo={historial ? 'Historial de inventario' : 'Movimiento de inventario'}>
        <button className="boton" onClick={() => setHistorial((h) => !h)}>{historial ? 'Nuevo movimiento' : 'Ver historial'}</button>
      </Encabezado>
      {historial ? <Historial /> : <Nuevo />}
    </>
  );
}

function Nuevo() {
  const perfil = usePerfil();
  const [tipo, setTipo] = useGuardado<Captura>(`eva:inv-tipo:${perfil.id}`, 'compra');
  const [lineas, setLineas] = useGuardado<Linea[]>(`eva:inv:${perfil.id}`, []);
  const [proveedor, setProveedor] = useState('');
  const [folio, setFolio] = useState('');
  const [obs, setObs] = useState('');
  const [bien, setBien] = useState('');
  const [revisar, setRevisar] = useState(false);
  const { margen_minimo: minimo } = useAjustes();
  const op = useOperacion<NuevoMovimiento, number>(`eva:inv-pendiente:${perfil.id}`, registrarMovimiento);
  const bloqueado = op.ocupado || !!op.pendiente;

  // En un ajuste se captura lo contado; la base recibe la diferencia.
  const calculadas = lineas.map((l) => {
    const n = leerEntero(l.cantidad);
    const cambio = n === null ? null : tipo === 'ajuste' ? n - l.hay : tipo === 'merma' ? -n : n;
    const costo = leerDinero(l.costo);
    const mal = cambio === null || (tipo !== 'ajuste' && cambio === 0) || l.hay + cambio < 0 || (tipo === 'compra' && costo === null);
    const consejos = tipo === 'compra' && n && costo !== null ? consejosCompra({ cantidad: n, costo, precio: l.precio ?? 0, costoAnterior: l.costoAnterior ?? 0 }, minimo) : [];
    return { ...l, consejos, cambio, costoN: costo ?? 0, final: cambio === null ? null : l.hay + cambio, mal };
  });
  const aMandar = calculadas.filter((l) => l.cambio);
  const piezas = calculadas.reduce((a, l) => a + (l.cambio ?? 0), 0);
  const total = sumar(calculadas.map((l) => ({ precio: l.costoN, cantidad: Math.abs(l.cambio ?? 0) })));

  function agregar(p: Producto) {
    if (bloqueado) return;
    setBien('');
    op.setError('');
    setLineas((ls) => {
      const previa = ls.find((l) => l.id === p.id);
      if (previa) {
        const n = leerEntero(previa.cantidad) ?? 0;
        return ls.map((l) => (l.id === p.id ? { ...l, hay: p.existencia, precio: p.precio, costoAnterior: p.costo, cantidad: String(n + 1) } : l));
      }
      return [{ id: p.id, codigo: p.codigo, nombre: p.nombre, variante: p.variante, hay: p.existencia, cantidad: '1', costo: p.costo ? p.costo.toFixed(2) : '', precio: p.precio, costoAnterior: p.costo }, ...ls];
    });
  }
  const poner = (id: string, campo: 'cantidad' | 'costo', v: string) => {
    op.setError('');
    setLineas((ls) => ls.map((l) => (l.id === id ? { ...l, [campo]: v } : l)));
  };
  function terminar() {
    setLineas([]);
    setProveedor('');
    setFolio('');
    setObs('');
    setBien('Movimiento registrado. Las existencias están al día.');
  }
  async function guardar(confirmado: boolean) {
    setBien('');
    setRevisar(false);
    if (calculadas.some((l) => l.mal)) return op.setError('Revisa los renglones marcados en rojo.');
    if (!aMandar.length) return op.setError('No hay cambios que registrar.');
    if (tipo !== 'compra' && !obs.trim()) return op.setError('Escribe el motivo en observaciones.');
    if (!confirmado && calculadas.some((l) => l.consejos.some((c) => c.grave))) return setRevisar(true);
    const res = await op.ejecutar({
      id: crypto.randomUUID(), tipo, proveedor: tipo === 'compra' ? proveedor.trim() : '',
      nota: [tipo === 'compra' && folio.trim() && `Folio ${folio.trim()}`, obs.trim()].filter(Boolean).join('. '),
      items: aMandar.map((l) => ({ id: l.id, cantidad: tipo === 'merma' ? -l.cambio! : l.cambio!, ...(tipo === 'compra' ? { costo: l.costoN } : {}) })),
    });
    if (res) terminar();
  }
  return (
    <div className="con-panel">
      <section className="contenido">
        <BuscadorEscaner etiqueta="Código o nombre del producto" elegir={agregar} deshabilitado={bloqueado} autoFocus />
        {op.pendiente
          ? <Pendiente que="la captura" ocupado={op.ocupado} error={op.error} reintentar={async () => { if (await op.reintentar()) terminar(); }} />
          : <Aviso>{op.error}</Aviso>}
        <Aviso tipo="bien">{bien}</Aviso>
        {lineas.length > 0 && (
          <div className="tabla">
            <table>
              <thead><tr><th>Código</th><th>Producto</th><th className="num">Actual</th><th>{tipo === 'ajuste' ? 'Contado' : 'Cantidad'}</th>{tipo === 'compra' && <th>Costo por pieza</th>}<th className="num">Resultante</th><th><span className="oculto">Quitar</span></th></tr></thead>
              <tbody>
                {calculadas.map((l) => (
                  <tr key={l.id}>
                    <td>{l.codigo}</td><td><NombreProducto p={l} />{l.consejos.map((c) => (
                      <small key={c.texto} className={`bloque ${c.grave ? 'rojo' : 'ambar'}`}>{c.texto}{' '}
                        {c.corregirA !== undefined && <button type="button" className="enlace" disabled={bloqueado} onClick={() => poner(l.id, 'costo', c.corregirA!.toFixed(2))}>Usar {dinero(c.corregirA)}</button>}
                        {c.revisarPrecio && <Link className="enlace" to={`/productos/${l.id}`}>Cambiar precio</Link>}
                      </small>
                    ))}</td><td className="num">{entero(l.hay)}</td>
                    <td><input className="corto" inputMode="numeric" aria-label={`Cantidad de ${l.nombre} ${l.variante}`} disabled={bloqueado} value={l.cantidad} onChange={(e) => poner(l.id, 'cantidad', e.target.value)} /></td>
                    {tipo === 'compra' && <td><input className="corto" inputMode="decimal" aria-label={`Costo de ${l.nombre} ${l.variante}`} aria-invalid={leerDinero(l.costo) === null} disabled={bloqueado} value={l.costo} onChange={(e) => poner(l.id, 'costo', e.target.value)} /></td>}
                    <td className="num"><b className={l.mal ? 'rojo' : ''}>{l.final === null ? 'Revisar' : l.final < 0 ? 'Insuficiente' : entero(l.final)}</b></td>
                    <td className="num"><button className="enlace" disabled={bloqueado} aria-label={`Quitar ${l.nombre} ${l.variante}`} onClick={() => setLineas((ls) => ls.filter((x) => x.id !== l.id))}>Quitar</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <aside className="panel">
        <fieldset className="grupo" disabled={bloqueado}>
          <Campo etiqueta="Tipo de movimiento" duda={<>
            <p><b>Entrada por compra:</b> llegó mercancía. Suma piezas y actualiza el costo.</p>
            <p><b>Merma o daño:</b> se rompió, caducó o se perdió. Resta piezas.</p>
            <p><b>Ajuste por conteo:</b> contaste y no cuadra. Escribe cuántas hay de verdad y el sistema calcula la diferencia.</p>
          </>}>{(id) => (
            <select id={id} value={tipo} onChange={(e) => setTipo(e.target.value as Captura)}>
              <option value="compra">Entrada por compra</option>
              {perfil.rol === 'admin' && <option value="merma">Salida por merma o daño</option>}
              {perfil.rol === 'admin' && <option value="ajuste">Ajuste por conteo</option>}
            </select>
          )}</Campo>
          {tipo === 'compra' && <Campo etiqueta="Proveedor" value={proveedor} onChange={(e) => setProveedor(e.target.value)} />}
          {tipo === 'compra' && <Campo etiqueta="Folio de factura o nota" value={folio} onChange={(e) => setFolio(e.target.value)} />}
          <Campo etiqueta={tipo === 'compra' ? 'Observaciones' : 'Motivo'}>{(id) => <textarea id={id} rows={3} value={obs} onChange={(e) => setObs(e.target.value)} />}</Campo>
        </fieldset>
        <div className="grupo">
          <Renglon a="Piezas" b={`${piezas > 0 ? '+' : ''}${entero(piezas).replace('-', '−')}`} />
          {tipo !== 'ajuste' && <Renglon clase="fuerte" a={tipo === 'compra' ? 'Costo total' : 'Costo perdido'} b={dinero(total)} />}
          <button className="boton principal grande" disabled={bloqueado || !lineas.length} onClick={() => guardar(false)}>{op.ocupado ? 'Registrando…' : 'Registrar movimiento'}</button>
        </div>
      </aside>
      {revisar && (
        <Dialogo titulo="Revisa antes de registrar" cerrar={() => setRevisar(false)} ancho>
          <div className="lista">
            {calculadas.flatMap((l) => l.consejos.filter((c) => c.grave).map((c) => (
              <div className="renglon" key={l.id + c.texto}><span><NombreProducto p={l} /><small>{c.texto}</small></span></div>
            )))}
          </div>
          <div className="acciones">
            <button className="boton principal grande" onClick={() => setRevisar(false)}>Volver a revisar</button>
            <button className="boton grande" onClick={() => guardar(true)}>Está bien, registrar así</button>
          </div>
        </Dialogo>
      )}
    </div>
  );
}

function Historial() {
  const [tipo, setTipo] = useState('');
  const [limite, setLimite] = useState(50);
  const { datos, error, cargando } = useConsulta(() => listarMovimientos({ tipo }, limite), [tipo, limite]);
  return (
    <section className="contenido">
      <div className="filtros">
        <select aria-label="Tipo de movimiento" value={tipo} onChange={(e) => { setTipo(e.target.value); setLimite(50); }}>
          <option value="">Todos los movimientos</option>
          {(Object.keys(NOMBRE_TIPO) as Tipo[]).map((t) => <option key={t} value={t}>{NOMBRE_TIPO[t]}</option>)}
        </select>
      </div>
      <Aviso>{error}</Aviso>
      <div className="tabla" aria-busy={cargando}>
        <table>
          <thead><tr><th>Fecha</th><th>Movimiento</th><th>Código</th><th>Producto</th><th className="num">Cantidad</th><th className="num">Quedó en</th><th>Detalle</th></tr></thead>
          <tbody>
            {datos?.map((m) => (
              <tr key={m.id}>
                <td>{fecha(m.creado_en)}</td><td>{NOMBRE_TIPO[m.tipo]}</td><td>{m.productos.codigo}</td><td><NombreProducto p={m.productos} /></td>
                <td className="num">{m.cantidad > 0 ? `+${m.cantidad}` : `−${-m.cantidad}`}</td><td className="num">{entero(m.existencia_final)}</td>
                <td className="tenue">{[m.proveedor, m.nota, m.perfiles?.nombre].filter(Boolean).join('. ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {datos?.length === 0 && <p className="vacio">Sin movimientos.</p>}
      </div>
      {datos && datos.length === limite && limite < 1000 && <button className="boton" onClick={() => setLimite((l) => l + 100)}>Cargar más</button>}
    </section>
  );
}
