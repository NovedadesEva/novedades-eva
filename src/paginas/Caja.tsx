import { useRef, useState, type FormEvent } from 'react';
import { BuscadorEscaner, type Escaner } from '../componentes/BuscadorEscaner';
import { Encabezado } from '../componentes/Marco';
import { Aviso, Campo, Dialogo, NombreProducto, Pendiente, Renglon } from '../componentes/ui';
import { centavos, diaDe, dinero, fecha, hoy, leerDinero, leerEntero, sumar } from '../lib/formato';
import { useConsulta, useGuardado, useOperacion } from '../lib/ganchos';
import { usePerfil } from '../lib/sesion';
import { mensaje } from '../lib/supabase';
import {
  abrirTurno, cerrarTurno, miTurno, registrarDevolucion, registrarEfectivo, registrarVenta, resumenTurno, buscarVentas,
  type Corte, type Devolucion, type Efectivo, type FormaPago, type Turno, type Venta, type VentaGuardada,
} from '../servicios/caja';
import { porCodigo, porIds, porNombre, type Producto } from '../servicios/productos';

const PAGOS: [FormaPago, string][] = [['efectivo', 'Efectivo'], ['tarjeta', 'Tarjeta'], ['transferencia', 'Transferencia']];
interface Linea { id: string; codigo: string; nombre: string; variante: string; precio: number; existencia: number; cantidad: number; revisarPrecio?: boolean }

export default function Caja() {
  const perfil = usePerfil();
  const { datos, error, cargando, recargar } = useConsulta(async () => ({ turno: await miTurno(perfil.id) }), [perfil.id]);
  if (!datos) {
    return (
      <>
        <Encabezado titulo="Caja" />
        <section className="contenido">
          {cargando ? <p className="tenue">Cargando…</p> : <><Aviso>{error}</Aviso><button className="boton" onClick={recargar}>Volver a intentar</button></>}
        </section>
      </>
    );
  }
  return datos.turno ? <Vender key={datos.turno.id} turno={datos.turno} alCerrar={recargar} /> : <Abrir alAbrir={recargar} />;
}

function Abrir({ alAbrir }: { alAbrir: () => void }) {
  const [caja, setCaja] = useGuardado('eva:caja', '1');
  const [fondo, setFondo] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function abrir(e: FormEvent) {
    e.preventDefault();
    const n = leerEntero(caja);
    const f = leerDinero(fondo);
    if (!n || n > 99) return setError('Revisa el número de caja.');
    if (f === null) return setError('Escribe el efectivo inicial. Si no hay, pon 0.');
    setOcupado(true);
    setError('');
    try {
      await abrirTurno(n, f);
      alAbrir();
    } catch (x) {
      setError(mensaje(x));
      setOcupado(false);
    }
  }
  return (
    <>
      <Encabezado titulo="Abrir turno" />
      <form className="contenido angosto formulario" onSubmit={abrir}>
        <p className="tenue">Cuenta el efectivo del cajón antes de empezar a vender.</p>
        <Campo etiqueta="Número de caja" duda="Si la tienda tiene una sola computadora para cobrar, siempre es 1. Con dos o más, cada una lleva su número." inputMode="numeric" value={caja} onChange={(e) => setCaja(e.target.value)} />
        <Campo etiqueta="Efectivo inicial" duda="El dinero que ya hay en el cajón para dar cambio, antes de la primera venta. Al cerrar, el sistema lo suma a lo cobrado para saber cuánto debe haber." inputMode="decimal" autoFocus value={fondo} onChange={(e) => setFondo(e.target.value)} />
        <Aviso>{error}</Aviso>
        <button className="boton principal grande" disabled={ocupado}>{ocupado ? 'Abriendo…' : 'Abrir turno'}</button>
      </form>
    </>
  );
}

function Vender({ turno, alCerrar }: { turno: Turno; alCerrar: () => void }) {
  const [lineas, setLineas] = useGuardado<Linea[]>(`eva:carro:${turno.id}`, []);
  const [forma, setForma] = useState<FormaPago>('efectivo');
  const [recibido, setRecibido] = useState('');
  const [ultima, setUltima] = useState<{ folio: number; cambio: number | null; total: number } | null>(null);
  const [dialogo, setDialogo] = useState<'' | 'cerrar' | 'efectivo' | 'devolucion'>('');
  const escaner = useRef<Escaner>(null);
  const venta = useOperacion<Venta, number>(`eva:venta:${turno.id}`, registrarVenta);
  const bloqueado = venta.ocupado || !!venta.pendiente;

  // Un producto leído justo mientras se cobra no debe colarse en un carro que ya se mandó.
  const enCobro = useRef(false);
  enCobro.current = bloqueado;

  const total = sumar(lineas);
  const piezas = lineas.reduce((a, l) => a + l.cantidad, 0);
  const pago = leerDinero(recibido);
  const cambio = pago === null ? null : (centavos(pago) - centavos(total)) / 100;
  const sinExistencia = lineas.some((l) => l.cantidad > l.existencia);

  // El cliente puede ver esta pantalla: aquí no se habla de costos ni de pérdidas.
  const conPrecioDudoso = lineas.filter((l) => l.revisarPrecio);
  // El billete más grande es de $1,000: con un cambio así, algo se tecleó de más.
  const cambioRaro = forma === 'efectivo' && lineas.length > 0 && cambio !== null && cambio >= 1000;
  const deOtroDia = diaDe(turno.abierto_en) !== hoy();

  function agregar(p: Producto) {
    if (enCobro.current) return;
    setUltima(null);
    venta.setError('');
    setLineas((ls) => {
      const datos = { id: p.id, codigo: p.codigo, nombre: p.nombre, variante: p.variante, precio: p.precio, existencia: p.existencia, revisarPrecio: p.precio <= p.costo || p.precio === 0 };
      return ls.some((l) => l.id === p.id)
        ? ls.map((l) => (l.id === p.id ? { ...datos, cantidad: l.cantidad + 1 } : l))
        : [{ ...datos, cantidad: 1 }, ...ls];
    });
  }
  const poner = (id: string, cantidad: number) => {
    venta.setError('');
    setLineas((ls) => (cantidad < 1 ? ls.filter((l) => l.id !== id) : ls.map((l) => (l.id === id ? { ...l, cantidad: Math.min(cantidad, 9999) } : l))));
  };

  function vaciar() {
    setLineas([]);
    setRecibido('');
    setForma('efectivo');
    escaner.current?.enfocar();
  }
  function terminar(res: { r: number; args: Venta } | null) {
    if (!res) return;
    const { args, r } = res;
    vaciar();
    setUltima({ folio: r, total: args.total, cambio: args.recibido === null ? null : (centavos(args.recibido) - centavos(args.total)) / 100 });
  }
  // Tras un rechazo se traen precios y existencias al día.
  async function refrescar() {
    try {
      const actuales = new Map((await porIds(lineas.map((l) => l.id))).map((p) => [p.id, p]));
      setLineas((ls) => ls.flatMap((l) => {
        const p = actuales.get(l.id);
        return p?.activo ? [{ ...l, nombre: p.nombre, variante: p.variante, precio: p.precio, existencia: p.existencia, revisarPrecio: p.precio <= p.costo || p.precio === 0 }] : [];
      }));
    } catch { /* El aviso de la venta ya explica el problema. */ }
  }
  async function cobrar() {
    if (bloqueado || !lineas.length) return;
    if (sinExistencia) return venta.setError('Hay productos con más piezas que las existentes.');
    if (forma === 'efectivo' && (pago === null || cambio === null || cambio < 0)) return venta.setError('Revisa el efectivo recibido.');
    enCobro.current = true;
    const res = await venta.ejecutar({
      id: crypto.randomUUID(), turno: turno.id, forma, total, recibido: forma === 'efectivo' ? pago : null,
      items: lineas.map((l) => ({ id: l.id, cantidad: l.cantidad })),
    });
    if (res) terminar(res); else if (!venta.quedoIncierto()) await refrescar();
  }
  function enterEnEfectivo() {
    // Si dispararon la pistola aquí por error, eso es un producto, no dinero.
    if (/^\d{8,}$/.test(recibido.trim())) {
      escaner.current?.procesar(recibido);
      setRecibido('');
      return;
    }
    void cobrar();
  }

  return (
    <>
      <Encabezado titulo="Caja">
        <span className="tenue">Caja {turno.caja}, abierta {fecha(turno.abierto_en)}</span>
        <button className="boton" disabled={bloqueado} onClick={() => setDialogo('devolucion')}>Ventas y devoluciones</button>
        <button className="boton" disabled={bloqueado} onClick={() => setDialogo('efectivo')}>Retiro o ingreso</button>
        <button className="boton" disabled={bloqueado || lineas.length > 0} title={lineas.length ? 'Termina o cancela la venta primero' : undefined} onClick={() => setDialogo('cerrar')}>Cerrar turno</button>
      </Encabezado>
      <div className="con-panel">
        <section className="contenido">
          <BuscadorEscaner ref={escaner} etiqueta="Código o nombre del producto" elegir={agregar} deshabilitado={bloqueado} autoFocus />
          {venta.pendiente
            ? <Pendiente que="la venta" ocupado={venta.ocupado} error={venta.error} reintentar={async () => { const r = await venta.reintentar(); if (r) terminar(r); }} />
            : <Aviso>{venta.error}</Aviso>}
          {deOtroDia && <Aviso tipo="nota">Este turno se abrió el {fecha(turno.abierto_en)}. Ciérralo y abre uno nuevo para no mezclar el dinero de dos días.</Aviso>}
          {conPrecioDudoso.length > 0 && <Aviso tipo="nota">Confirma el precio de {conPrecioDudoso.map((l) => l.nombre).join(', ')} con el encargado antes de cobrar.</Aviso>}
          {ultima && (
            <div className="aviso bien venta-lista" role="status">
              <strong>Venta {ultima.folio} registrada por {dinero(ultima.total)}</strong>
              {ultima.cambio !== null && <span>Cambio <b>{dinero(ultima.cambio)}</b></span>}
            </div>
          )}
          {lineas.length > 0 && (
            <div className="tabla">
              <table>
                <thead><tr><th>Código</th><th>Producto</th><th className="num">Precio</th><th>Cantidad</th><th className="num">Importe</th></tr></thead>
                <tbody>
                  {lineas.map((l) => (
                    <tr key={l.id}>
                      <td>{l.codigo}</td>
                      <td><NombreProducto p={l} />{l.cantidad > l.existencia && <small className="rojo bloque">{l.existencia ? `Solo hay ${l.existencia}` : 'Sin existencia'}</small>}</td>
                      <td className="num">{dinero(l.precio)}</td>
                      <td>
                        <div className="cantidad">
                          <button aria-label={`Quitar uno de ${l.nombre} ${l.variante}`} disabled={bloqueado} onClick={() => poner(l.id, l.cantidad - 1)}>−</button>
                          <span>{l.cantidad}</span>
                          <button aria-label={`Agregar uno de ${l.nombre} ${l.variante}`} disabled={bloqueado} onClick={() => poner(l.id, l.cantidad + 1)}>+</button>
                        </div>
                      </td>
                      <td className="num"><b>{dinero(sumar([l]))}</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <aside className="panel">
          <div className="grupo">
            <div className="total"><div className="renglon tenue"><span>Total</span><span>{piezas} {piezas === 1 ? 'pieza' : 'piezas'}</span></div><output>{dinero(total)}</output></div>
            <div className="campo">
              <span className="rotulo">Forma de pago</span>
              <div className="pagos" role="group" aria-label="Forma de pago">
                {PAGOS.map(([v, t]) => <button key={v} type="button" aria-pressed={forma === v} disabled={bloqueado} onClick={() => setForma(v)}>{t}</button>)}
              </div>
            </div>
            {forma === 'efectivo' && (
              <>
                <Campo etiqueta="Efectivo recibido" className="grande num" inputMode="decimal" autoComplete="off" disabled={bloqueado} value={recibido}
                  onChange={(e) => { setRecibido(e.target.value); venta.setError(''); }} onKeyDown={(e) => { if (e.key === 'Enter') enterEnEfectivo(); }} />
                {cambioRaro && <Aviso tipo="nota">¿Recibiste {dinero(pago ?? 0)}? El cambio es muy alto; revisa la cantidad.</Aviso>}
                {cambio !== null && lineas.length > 0 && <Renglon clase={cambio < 0 ? 'cambio rojo' : 'cambio'} a={cambio < 0 ? 'Falta' : 'Cambio'} b={dinero(Math.abs(cambio))} />}
              </>
            )}
          </div>
          <div className="grupo">
            <button className="boton principal grande" disabled={bloqueado || !lineas.length || sinExistencia} onClick={cobrar}>{venta.ocupado ? 'Registrando…' : `Cobrar ${dinero(total)}`}</button>
            <button className="boton" disabled={bloqueado || !lineas.length} onClick={() => { if (window.confirm('¿Cancelar esta venta?')) { venta.setError(''); vaciar(); } }}>Cancelar venta</button>
          </div>
        </aside>
      </div>
      {dialogo === 'cerrar' && <Cerrar turno={turno} cancelar={() => setDialogo('')} alCerrar={alCerrar} />}
      {dialogo === 'efectivo' && <MoverEfectivo turno={turno} cerrar={() => setDialogo('')} />}
      {dialogo === 'devolucion' && <Devolver turno={turno} cerrar={() => setDialogo('')} />}
    </>
  );
}

export function Cerrar({ turno, cancelar, alCerrar }: { turno: Turno; cancelar: () => void; alCerrar: () => void }) {
  const { datos: r, error: noCarga, recargar } = useConsulta(() => resumenTurno(turno.id), [turno.id]);
  const [contado, setContado] = useState('');
  const [corte, setCorte] = useState<Corte | null>(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const n = leerDinero(contado);
  const diferencia = r && n !== null ? (centavos(n) - centavos(r.esperado)) / 100 : null;

  async function cerrar(e: FormEvent) {
    e.preventDefault();
    if (n === null) return setError('Escribe el efectivo contado.');
    setOcupado(true);
    setError('');
    try {
      setCorte(await cerrarTurno(turno.id, n));
    } catch (x) {
      setError(mensaje(x));
      recargar();
    } finally {
      setOcupado(false);
    }
  }
  const nombre = (d: number) => (d < 0 ? 'Faltante' : d > 0 ? 'Sobrante' : 'Sin diferencia');
  if (corte) {
    return (
      <Dialogo titulo="Turno cerrado" cerrar={alCerrar}>
        <div className="lista">
          <Renglon a="Efectivo esperado" b={dinero(corte.esperado)} />
          <Renglon a="Efectivo contado" b={dinero(corte.contado)} />
          <Renglon clase={corte.diferencia ? 'fuerte rojo' : 'fuerte'} a={nombre(corte.diferencia)} b={dinero(Math.abs(corte.diferencia))} />
        </div>
        <button className="boton principal grande" onClick={alCerrar}>Listo</button>
      </Dialogo>
    );
  }
  return (
    <Dialogo titulo={`Corte de caja ${turno.caja}`} cerrar={cancelar} bloqueado={ocupado}>
      <Aviso>{noCarga}</Aviso>
      {r && (
        <form className="formulario" onSubmit={cerrar}>
          <div className="lista">
            <Renglon a="Efectivo inicial" b={dinero(r.fondo)} />
            <Renglon a="Ventas en efectivo" b={dinero(r.efectivo)} />
            <Renglon a="Retiros e ingresos" b={dinero(r.movimientos)} />
            <Renglon clase="fuerte" a="Efectivo esperado" b={dinero(r.esperado)} />
            <Renglon a="Tarjeta" b={dinero(r.tarjeta)} />
            <Renglon a="Transferencia" b={dinero(r.transferencia)} />
            <Renglon a="Tickets" b={r.tickets} />
          </div>
          <Campo etiqueta="Efectivo contado" duda="Cuenta los billetes y monedas del cajón y escribe el total, incluido el efectivo inicial. No sumes tarjeta ni transferencia." className="grande num" inputMode="decimal" autoFocus value={contado} onChange={(e) => setContado(e.target.value)} />
          {diferencia !== null && <Renglon clase={diferencia ? 'fuerte rojo' : 'fuerte'} a={nombre(diferencia)} b={dinero(Math.abs(diferencia))} />}
          {r && diferencia !== null && diferencia !== 0 && (
            <Aviso tipo="nota">
              {diferencia > 0 && [r.tarjeta, r.transferencia, r.tarjeta + r.transferencia].some((x) => x > 0 && centavos(x) === centavos(diferencia))
                ? 'Sobra justo lo que se cobró sin efectivo. Cuenta solo billetes y monedas.'
                : r.fondo > 0 && centavos(-diferencia) === centavos(r.fondo)
                  ? 'Falta justo el efectivo inicial. Inclúyelo en la cuenta.'
                  : 'Vuelve a contar antes de cerrar. Revisa también si faltó registrar un retiro o un ingreso.'}
            </Aviso>
          )}
          <Aviso>{error}</Aviso>
          <button className="boton principal grande" disabled={ocupado}>{ocupado ? 'Cerrando…' : 'Cerrar turno'}</button>
        </form>
      )}
    </Dialogo>
  );
}

function MoverEfectivo({ turno, cerrar }: { turno: Turno; cerrar: () => void }) {
  const [tipo, setTipo] = useState('retiro');
  const [monto, setMonto] = useState('');
  const [motivo, setMotivo] = useState('');
  const op = useOperacion<Efectivo, void>(`eva:efectivo:${turno.id}`, registrarEfectivo);
  async function guardar(e: FormEvent) {
    e.preventDefault();
    const n = leerDinero(monto);
    if (!n) return op.setError('Revisa el monto.');
    if (!motivo.trim()) return op.setError('Escribe el motivo.');
    if (await op.ejecutar({ id: crypto.randomUUID(), turno: turno.id, monto: tipo === 'retiro' ? -n : n, motivo: motivo.trim() })) cerrar();
  }
  return (
    <Dialogo titulo="Retiro o ingreso de efectivo" cerrar={cerrar} bloqueado={op.ocupado}>
      {op.pendiente ? (
        <Pendiente que="la operación" ocupado={op.ocupado} error={op.error} reintentar={async () => { if (await op.reintentar()) cerrar(); }} />
      ) : (
        <form className="formulario" onSubmit={guardar}>
          <Campo etiqueta="Tipo" duda="Retiro: sacas dinero del cajón, por ejemplo para el banco o pagar un proveedor. Ingreso: metes dinero que no viene de una venta, como más cambio.">{(id) => <select id={id} value={tipo} onChange={(e) => setTipo(e.target.value)}><option value="retiro">Retiro del cajón</option><option value="ingreso">Ingreso al cajón</option></select>}</Campo>
          <Campo etiqueta="Monto" inputMode="decimal" autoFocus value={monto} onChange={(e) => setMonto(e.target.value)} />
          <Campo etiqueta="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <Aviso>{op.error}</Aviso>
          <button className="boton principal grande" disabled={op.ocupado}>{op.ocupado ? 'Guardando…' : 'Registrar'}</button>
        </form>
      )}
    </Dialogo>
  );
}

const resumir = (v: VentaGuardada) => v.venta_detalle.map((d) => `${d.cantidad} ${d.productos.nombre}${d.productos.variante ? ` (${d.productos.variante})` : ''}`).join(', ');

function Devolver({ turno, cerrar }: { turno: Turno; cerrar: () => void }) {
  const [texto, setTexto] = useState('');
  const [buscado, setBuscado] = useState('');
  const [venta, setVenta] = useState<VentaGuardada | null>(null);
  const [cantidades, setCantidades] = useState<Record<string, number>>({});
  const [hecho, setHecho] = useState<number | null>(null);
  const op = useOperacion<Devolucion, number>(`eva:devolucion:${turno.id}`, registrarDevolucion);
  const ventas = useConsulta(async () => {
    if (!buscado) return buscarVentas();
    const folio = leerEntero(buscado);
    if (folio) return buscarVentas({ folio });
    const exacto = await porCodigo(buscado);
    const productos = exacto ? [exacto] : /^\d{8,}$/.test(buscado) ? [] : await porNombre(buscado, 20);
    return productos.length ? buscarVentas({ productos: productos.map((p) => p.id) }) : [];
  }, [buscado]);
  const forma = PAGOS.find(([v]) => v === venta?.forma_pago)?.[1].toLowerCase();
  const elegidos = venta?.venta_detalle.filter((d) => cantidades[d.producto_id] > 0) ?? [];
  const total = sumar(elegidos.map((d) => ({ precio: d.precio, cantidad: cantidades[d.producto_id] })));

  function elegir(v: VentaGuardada | null) {
    setVenta(v);
    setCantidades({});
    op.setError('');
  }
  async function devolver() {
    if (!venta || !elegidos.length) return;
    const res = await op.ejecutar({
      id: crypto.randomUUID(), venta: venta.id, turno: turno.id,
      items: elegidos.map((d) => ({ id: d.producto_id, cantidad: cantidades[d.producto_id] })),
    });
    if (res) setHecho(res.r);
  }
  if (hecho !== null) {
    return (
      <Dialogo titulo="Devolución registrada" cerrar={cerrar}>
        <div className="total"><span className="tenue">Entrega al cliente{forma ? ` por ${forma}` : ''}</span><output>{dinero(hecho)}</output></div>
        <p>Las piezas regresaron al inventario. Si alguna viene dañada, un administrador debe registrar la merma.</p>
        <button className="boton principal grande" onClick={cerrar}>Listo</button>
      </Dialogo>
    );
  }
  if (op.pendiente) {
    return (
      <Dialogo titulo="Devolución" cerrar={cerrar} bloqueado={op.ocupado}>
        <Pendiente que="la devolución" ocupado={op.ocupado} error={op.error} reintentar={async () => { const r = await op.reintentar(); if (r) setHecho(r.r); }} />
      </Dialogo>
    );
  }
  if (venta) {
    return (
      <Dialogo titulo={`Venta ${venta.folio}`} cerrar={cerrar} bloqueado={op.ocupado} ancho>
        <div className="renglon"><span className="tenue">{fecha(venta.creado_en)}, {dinero(venta.total)} por {forma}</span><button className="enlace" disabled={op.ocupado} onClick={() => elegir(null)}>Ver otras ventas</button></div>
        <div className="lista">
          <div className="renglon tenue"><span>Producto</span><span>Devolver</span></div>
          {venta.venta_detalle.map((d) => {
            const quedan = d.cantidad - d.devuelto;
            return (
              <div className="renglon" key={d.producto_id}>
                <span><NombreProducto p={d.productos} /><small>{d.cantidad} × {dinero(d.precio)}{d.devuelto > 0 && `, ya se devolvieron ${d.devuelto}`}</small></span>
                <select aria-label={`Piezas a devolver de ${d.productos.nombre} ${d.productos.variante}`} disabled={!quedan || op.ocupado} value={cantidades[d.producto_id] ?? 0}
                  onChange={(e) => setCantidades((c) => ({ ...c, [d.producto_id]: Number(e.target.value) }))}>
                  {Array.from({ length: quedan + 1 }, (_, i) => <option key={i}>{i}</option>)}
                </select>
              </div>
            );
          })}
        </div>
        <Renglon clase="fuerte" a="Se devuelve" b={dinero(total)} />
        <Aviso>{op.error}</Aviso>
        <button className="boton principal grande" disabled={!elegidos.length || op.ocupado} onClick={devolver}>{op.ocupado ? 'Registrando…' : 'Registrar devolución'}</button>
      </Dialogo>
    );
  }
  return (
    <Dialogo titulo="Ventas y devoluciones" cerrar={cerrar} ancho>
      <form className="fila abajo" onSubmit={(e) => { e.preventDefault(); setBuscado(texto.trim()); ventas.recargar(); }}>
        <Campo etiqueta="Buscar venta" autoFocus autoComplete="off" value={texto} onChange={(e) => { setTexto(e.target.value); if (!e.target.value) setBuscado(''); }}
          duda="Escanea el producto que traen a devolver y verás las ventas donde salió. También puedes escribir su nombre o el número de venta. Compara fecha y total con el cliente antes de elegir." />
        <button className="boton">Buscar</button>
      </form>
      <Aviso>{ventas.error}</Aviso>
      <div className="lista ventas" aria-busy={ventas.cargando}>
        <span className="tenue">{buscado ? `Resultados de "${buscado}"` : 'Ventas más recientes'}</span>
        {ventas.datos?.map((v) => (
          <button key={v.id} onClick={() => elegir(v)}>
            <span><b>Venta {v.folio}</b><small>{resumir(v)}</small></span>
            <span><b>{dinero(v.total)}</b><small>{fecha(v.creado_en)}</small></span>
          </button>
        ))}
        {ventas.datos?.length === 0 && !ventas.cargando && <p className="vacio">{buscado ? 'Ninguna venta coincide.' : 'Todavía no hay ventas.'}</p>}
      </div>
    </Dialogo>
  );
}
