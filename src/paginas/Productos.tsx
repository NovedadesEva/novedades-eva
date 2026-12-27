import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Encabezado } from '../componentes/Marco';
import { Aviso, Miniatura, NombreProducto } from '../componentes/ui';
import { descargarCsv } from '../lib/csv';
import { dinero, entero, hoy } from '../lib/formato';
import { useConsulta, useEspera } from '../lib/ganchos';
import { mensaje } from '../lib/supabase';
import { listarCategorias } from '../servicios/categorias';
import { listar, listarTodo, POR_PAGINA, porCodigo, urlFoto, type Filtros } from '../servicios/productos';

export default function Productos() {
  const navegar = useNavigate();
  const [params, setParams] = useSearchParams();
  const [texto, setTexto] = useState(params.get('texto') ?? '');
  const espera = useEspera(texto);
  const [aviso, setAviso] = useState('');
  const { datos: categorias } = useConsulta(listarCategorias, []);

  function poner(clave: string, valor: string) {
    setParams((p) => {
      const n = new URLSearchParams(p);
      if (valor) n.set(clave, valor); else n.delete(clave);
      if (clave !== 'pagina') n.delete('pagina');
      return n;
    }, { replace: true });
  }
  useEffect(() => { if (espera !== (params.get('texto') ?? '')) poner('texto', espera); }, [espera]);

  const leer = (k: string) => params.get(k) ?? '';
  const filtros: Filtros = { texto: leer('texto'), categoria: leer('categoria'), existencia: leer('existencia'), etiqueta: leer('etiqueta'), estado: leer('estado') };
  const pagina = Math.max(1, Number(leer('pagina')) || 1);
  const { datos, error, cargando } = useConsulta(() => listar(filtros, pagina), [params.toString()]);
  const total = datos?.total ?? 0;
  const primero = (pagina - 1) * POR_PAGINA + 1;

  async function abrirEscaneado() {
    try {
      const p = await porCodigo(texto);
      if (p) navegar(`/productos/${p.id}`);
    } catch (e) { setAviso(mensaje(e)); }
  }
  async function exportar() {
    setAviso('');
    try {
      const filas = await listarTodo(filtros);
      descargarCsv(`productos-${hoy()}`, [
        ['Código', 'Código de fábrica', 'Producto', 'Variante', 'Categoría', 'Costo', 'Precio', 'Existencia', 'Mínimo'],
        ...filas.map((p) => [p.codigo, p.codigo_fabricante ?? '', p.nombre, p.variante, p.categorias?.nombre ?? '', p.costo, p.precio, p.existencia, p.existencia_minima]),
      ]);
    } catch (e) { setAviso(mensaje(e)); }
  }
  const lista = (clave: string, etiqueta: string, opciones: [string, string][]) => (
    <select aria-label={etiqueta} value={leer(clave)} onChange={(e) => poner(clave, e.target.value)}>
      {opciones.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
    </select>
  );
  return (
    <>
      <Encabezado titulo="Productos">
        <button className="boton" onClick={exportar}>Exportar</button>
        <Link className="boton principal" to="/productos/nuevo">Nuevo producto</Link>
      </Encabezado>
      <section className="contenido">
        <div className="filtros">
          <input type="search" aria-label="Buscar producto" placeholder="Escanear código o buscar por nombre" autoFocus value={texto}
            onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void abrirEscaneado(); }} />
          {lista('categoria', 'Categoría', [['', 'Todas las categorías'], ['ninguna', 'Sin categoría'], ...(categorias ?? []).map((c): [string, string] => [String(c.id), c.nombre])])}
          {lista('existencia', 'Existencia', [['', 'Cualquier existencia'], ['baja', 'Existencia baja'], ['cero', 'Agotados']])}
          {lista('etiqueta', 'Etiqueta', [['', 'Cualquier etiqueta'], ['pendiente', 'Pendiente'], ['impresa', 'Impresa']])}
          {lista('estado', 'Estado', [['', 'Activos'], ['bajas', 'Dados de baja']])}
        </div>
        <Aviso>{aviso || error}</Aviso>
        <div className="tabla" aria-busy={cargando}>
          <table>
            <thead><tr><th>Código</th><th>Producto</th><th>Categoría</th><th className="num">Costo</th><th className="num">Precio</th><th className="num">Existencia</th><th>Etiqueta</th><th><span className="oculto">Acciones</span></th></tr></thead>
            <tbody>
              {datos?.filas.map((p) => (
                <tr key={p.id}>
                  <td>{p.codigo}</td><td><span className="con-mini"><Miniatura src={urlFoto(p)} /><NombreProducto p={p} /></span></td><td>{p.categorias?.nombre ?? <span className="tenue">Sin categoría</span>}</td>
                  <td className="num">{dinero(p.costo)}</td><td className="num">{dinero(p.precio)}</td>
                  <td className="num">{p.existencia_baja ? <b className="rojo">{entero(p.existencia)}, {p.existencia === 0 ? 'agotado' : 'bajo'}</b> : entero(p.existencia)}</td>
                  <td>{p.codigo_fabricante ? <span className="tenue">De fábrica</span> : p.etiqueta_pendiente ? <span className="ambar">Pendiente</span> : 'Impresa'}</td>
                  <td className="num"><Link className="enlace" to={`/productos/${p.id}`} aria-label={`Editar ${p.nombre} ${p.variante}`}>Editar</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
          {datos?.filas.length === 0 && <p className="vacio">{total === 0 && !params.toString() ? 'Todavía no hay productos. Registra el primero.' : 'Ningún producto coincide.'}</p>}
        </div>
        <div className="paginas">
          <span>{total > 0 && datos?.filas.length ? `${entero(primero)} a ${entero(primero + datos.filas.length - 1)} de ${entero(total)} productos` : ''}</span>
          <div className="fila">
            <button className="boton" disabled={pagina <= 1} onClick={() => poner('pagina', String(pagina - 1))}>Anterior</button>
            <button className="boton" disabled={pagina * POR_PAGINA >= total} onClick={() => poner('pagina', String(pagina + 1))}>Siguiente</button>
          </div>
        </div>
      </section>
    </>
  );
}
