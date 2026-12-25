import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Encabezado } from '../componentes/Marco';
import { Aviso, Duda, NombreProducto } from '../componentes/ui';
import { descargarCsv } from '../lib/csv';
import { diaCorto, dinero, entero, fecha, hoy, sumarDias } from '../lib/formato';
import { useConsulta } from '../lib/ganchos';
import { listarTurnos, type Turno } from '../servicios/caja';
import { useAjustes } from '../servicios/ajustes';
import { masVendidos, productosPorRevisar, ventasPorDia, type Dia, type PorRevisar } from '../servicios/reportes';
import { Cerrar } from './Caja';

const PERIODOS: [string, string][] = [['hoy', 'Hoy'], ['7', 'Últimos 7 días'], ['mes', 'Este mes'], ['anterior', 'Mes anterior'], ['fechas', 'Elegir fechas']];

function rango(periodo: string): [string, string] {
  const h = hoy();
  const inicio = `${h.slice(0, 7)}-01`;
  if (periodo === '7') return [sumarDias(h, -6), h];
  if (periodo === 'mes') return [inicio, h];
  if (periodo === 'anterior') {
    const fin = sumarDias(inicio, -1);
    return [`${fin.slice(0, 7)}-01`, fin];
  }
  return [h, h];
}
// Más de 31 barras no se leen: se agrupan por mes.
function agrupar(dias: Dia[]): { nombre: string; ventas: number }[] {
  if (dias.length <= 31) return dias.map((d) => ({ nombre: diaCorto(d.dia), ventas: d.ventas }));
  const meses = new Map<string, number>();
  for (const d of dias) meses.set(d.dia.slice(0, 7), (meses.get(d.dia.slice(0, 7)) ?? 0) + d.ventas);
  return [...meses].map(([m, ventas]) => ({ nombre: m, ventas }));
}

export default function Reportes() {
  const [periodo, setPeriodo] = useState('7');
  const [fechas, setFechas] = useState<[string, string]>(() => rango('7'));
  const [desde, hasta] = periodo === 'fechas' ? fechas : rango(periodo);
  const dias = desde && hasta ? (Date.parse(hasta) - Date.parse(desde)) / 86_400_000 + 1 : 0;
  const valido = dias >= 1 && dias <= 366;
  const reporte = useConsulta(async () => {
    if (!valido) return null;
    const [porDia, productos] = await Promise.all([ventasPorDia(desde, hasta), masVendidos(desde, hasta)]);
    return { porDia, productos };
  }, [desde, hasta, valido]);
  const turnos = useConsulta(listarTurnos, []);
  const [cerrando, setCerrando] = useState<Turno | null>(null);

  const d = valido ? reporte.datos : null;
  const suma = (k: 'ventas' | 'costo' | 'utilidad' | 'tickets') => d?.porDia.reduce((a, x) => a + x[k], 0) ?? 0;
  const ventas = suma('ventas');
  const barras = d ? agrupar(d.porDia) : [];
  const tope = Math.max(1, ...barras.map((b) => b.ventas));
  const cifras: [string, string][] = [
    ['Ventas', dinero(ventas)], ['Costo de ventas', dinero(suma('costo'))], ['Utilidad bruta', dinero(suma('utilidad'))],
    ['Margen bruto', ventas > 0 ? `${((suma('utilidad') / ventas) * 100).toFixed(1)}%` : 'Sin ventas'], ['Tickets', entero(suma('tickets'))],
  ];
  return (
    <>
      <Encabezado titulo="Reportes">
        <select aria-label="Periodo" value={periodo} onChange={(e) => { if (e.target.value === 'fechas') setFechas([desde, hasta]); setPeriodo(e.target.value); }}>
          {PERIODOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
        {periodo === 'fechas' && <input type="date" aria-label="Desde" value={fechas[0]} max={fechas[1]} onChange={(e) => setFechas([e.target.value, fechas[1]])} />}
        {periodo === 'fechas' && <input type="date" aria-label="Hasta" value={fechas[1]} min={fechas[0]} max={hoy()} onChange={(e) => setFechas([fechas[0], e.target.value])} />}
        <button className="boton" disabled={!d} onClick={() => d && descargarCsv(`ventas-${desde}-a-${hasta}`, [
          ['Día', 'Tickets', 'Ventas', 'Costo', 'Utilidad bruta'], ...d.porDia.map((x) => [x.dia, x.tickets, x.ventas, x.costo, x.utilidad]),
        ])}>Exportar</button>
      </Encabezado>
      <section className="contenido separado">
        <Aviso>{!valido ? 'Elige un periodo de 1 a 366 días.' : reporte.error}</Aviso>
        {d && (
          <>
            <Duda sobre="Resumen" rotulo={<h2>Resumen</h2>}>
              <p><b>Ventas:</b> lo cobrado, menos devoluciones.</p>
              <p><b>Costo de ventas:</b> lo que le costaron a la tienda esas piezas.</p>
              <p><b>Utilidad bruta:</b> ventas menos costo. Todavía no descuenta renta, sueldos ni mermas.</p>
              <p><b>Margen bruto:</b> qué parte de cada venta es utilidad. Con 40%, de cada $100 quedan $40.</p>
            </Duda>
            <dl className="cifras">{cifras.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
            {suma('utilidad') < 0 && <Aviso>En este periodo se perdió dinero: lo vendido costó más de lo que se cobró.</Aviso>}
            {barras.length > 1 && (
              <div className="grupo">
                <h2>Ventas por {d.porDia.length <= 31 ? 'día' : 'mes'}</h2>
                <div className="tabla">
                  <div className={barras.length > 12 ? 'barras muchas' : 'barras'} role="img" aria-label={barras.map((b) => `${b.nombre}: ${dinero(b.ventas)}`).join('; ')}>
                    {barras.map((b, i) => (
                      <div key={b.nombre} title={`${b.nombre}: ${dinero(b.ventas)}`}>
                        <span>{b.ventas ? `$${entero(Math.round(b.ventas))}` : ''}</span>
                        <i style={{ height: `${Math.max(0, (b.ventas / tope) * 150)}px` }} />
                        <small>{barras.length <= 12 || i % 3 === 0 ? b.nombre : ''}</small>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
            <div className="grupo">
              <h2>Productos con más ventas</h2>
              <div className="tabla">
                <table>
                  <thead><tr><th>Código</th><th>Producto</th><th className="num">Piezas</th><th className="num">Ventas</th><th className="num">Utilidad</th><th className="num">Margen</th></tr></thead>
                  <tbody>{d.productos.map((p) => (
                    <tr key={p.id}><td>{p.codigo}</td><td><NombreProducto p={p} /></td><td className="num">{entero(p.piezas)}</td><td className="num">{dinero(p.ventas)}</td><td className="num">{dinero(p.utilidad)}</td>
                      <td className="num">{p.ventas > 0 ? `${((p.utilidad / p.ventas) * 100).toFixed(1)}%` : ''}</td></tr>
                  ))}</tbody>
                </table>
                {!d.productos.length && <p className="vacio">Sin ventas en este periodo.</p>}
              </div>
            </div>
          </>
        )}
        <Revisar />
        <div className="grupo">
          <h2>Turnos de caja recientes</h2>
          <Aviso>{turnos.error}</Aviso>
          <div className="tabla">
            <table>
              <thead><tr><th>Caja</th><th>Usuario</th><th>Apertura</th><th>Cierre</th><th className="num">Esperado</th><th className="num">Contado</th><th className="num">Diferencia</th></tr></thead>
              <tbody>{turnos.datos?.map((t) => {
                const dif = t.contado === null || t.esperado === null ? 0 : t.contado - t.esperado;
                return (
                  <tr key={t.id}><td>{t.caja}</td><td>{t.perfiles?.nombre}</td><td>{fecha(t.abierto_en)}</td>
                    <td>{t.cerrado_en ? fecha(t.cerrado_en) : <button className="enlace" onClick={() => setCerrando(t)}>Abierto, cerrar</button>}</td>
                    <td className="num">{t.esperado === null ? '' : dinero(t.esperado)}</td><td className="num">{t.contado === null ? '' : dinero(t.contado)}</td>
                    <td className="num">{t.cerrado_en && <b className={Math.abs(dif) > 0.004 ? 'rojo' : ''}>{dinero(dif)}</b>}</td></tr>
                );
              })}</tbody>
            </table>
            {turnos.datos?.length === 0 && <p className="vacio">Todavía no hay turnos.</p>}
          </div>
        </div>
      </section>
      {cerrando && <Cerrar turno={cerrando} cancelar={() => setCerrando(null)} alCerrar={() => { setCerrando(null); turnos.recargar(); }} />}
    </>
  );
}

function Revisar() {
  const { datos, error } = useConsulta(productosPorRevisar, []);
  const { margen_minimo, dias_sin_venta } = useAjustes();
  const grupos: [PorRevisar['tipo'], string, string, (p: PorRevisar) => string][] = [
    ['perdida', 'Se venden sin ganancia o con pérdida', 'Sube el precio o consigue mejor costo.', (p) => `Cuesta ${dinero(p.costo)}, se vende en ${dinero(p.precio)}`],
    ['margen', `Dejan menos del ${margen_minimo}%`, 'Revisa si todavía conviene ese precio.', (p) => `Quedan ${dinero(p.precio - p.costo)} de ${dinero(p.precio)}`],
    ['sin_costo', 'No tienen costo registrado', 'La utilidad real es menor a la que se ve en este reporte. Registra su costo con la próxima compra en Inventario.', (p) => `Se vende en ${dinero(p.precio)}, ${entero(p.existencia)} piezas`],
    ['parado', `Sin ventas en ${dias_sin_venta} días`, 'Es dinero detenido. Considera una oferta o no volver a surtirlos.', (p) => `${entero(p.existencia)} piezas${p.costo ? `, ${dinero(p.existencia * p.costo)} invertidos` : ''}`],
  ];
  return (
    <div className="grupo">
      <h2>Por revisar</h2>
      <Aviso>{error}</Aviso>
      {datos?.length === 0 && <p className="tenue">Todo en orden: ningún producto necesita revisión.</p>}
      {datos && grupos.map(([tipo, titulo, consejo, detalle]) => {
        const filas = datos.filter((d) => d.tipo === tipo);
        if (!filas.length) return null;
        return (
          <details key={tipo} className="revision">
            <summary><b className={tipo === 'perdida' ? 'rojo' : ''}>{entero(filas[0].total)}</b> {titulo}</summary>
            <p className="tenue">{consejo}</p>
            <div className="lista">
              {filas.map((p) => (
                <div className="renglon" key={p.id}>
                  <span><NombreProducto p={p} /><small>{detalle(p)}</small></span>
                  <Link className="enlace" to={`/productos/${p.id}`} aria-label={`Revisar ${p.nombre} ${p.variante}`}>Revisar</Link>
                </div>
              ))}
            </div>
            {filas[0].total > filas.length && <small className="tenue">Se muestran los primeros {filas.length}.</small>}
          </details>
        );
      })}
    </div>
  );
}
