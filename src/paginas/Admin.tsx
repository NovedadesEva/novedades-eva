import { useState, type FormEvent } from 'react';
import { GenerarClave } from '../componentes/GenerarClave';
import { Encabezado } from '../componentes/Marco';
import { Aviso, Campo, Dialogo, Duda } from '../componentes/ui';
import { leerEntero } from '../lib/formato';
import { useConsulta } from '../lib/ganchos';
import { usePerfil, type Perfil } from '../lib/sesion';
import { mensaje } from '../lib/supabase';
import { cambiarCategoria, crearCategoria, DATOS_COMUNES, listarCategorias, MAX_DATOS, mismoDato, type Categoria } from '../servicios/categorias';
import { guardarAjustes, leerAjustes, type Ajustes } from '../servicios/ajustes';
import { cambiarUsuario, eliminarCuenta, listarUsuarios } from '../servicios/usuarios';

export default function Admin() {
  const yo = usePerfil();
  const usuarios = useConsulta(listarUsuarios, []);
  const categorias = useConsulta(listarCategorias, []);
  const [nueva, setNueva] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [clave, setClave] = useState<Perfil | null>(null);
  const [editando, setEditando] = useState<Categoria | null>(null);

  async function correr(fn: () => Promise<unknown>, despues: () => void): Promise<boolean> {
    setOcupado(true);
    setError('');
    try {
      await fn();
      return true;
    } catch (e) {
      setError(mensaje(e));
      return false;
    } finally {
      despues();
      setOcupado(false);
    }
  }
  async function agregar(e: FormEvent) {
    e.preventDefault();
    if (nueva.trim() && (await correr(async () => setEditando(await crearCategoria(nueva.trim())), categorias.recargar))) setNueva('');
  }
  const usuario = (u: Perfil, datos: Partial<Perfil>) => correr(() => cambiarUsuario(u.id, datos), usuarios.recargar);
  // Se guarda al salir del campo, solo si cambió.
  const nombre = (valor: string, etiqueta: string, guardar: (v: string) => void) => (
    <input key={valor} defaultValue={valor} aria-label={etiqueta} disabled={ocupado}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
      onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== valor) guardar(v); else e.target.value = valor; }} />
  );
  return (
    <>
      <Encabezado titulo="Administración" />
      <section className="contenido separado">
        <Aviso>{error || usuarios.error || categorias.error}</Aviso>
        <div className="grupo">
          <h2>Usuarios</h2>
          <p className="tenue">Cada persona crea su cuenta desde la pantalla de entrada y aparece aquí sin activar. Actívala solo si la conoces.</p>
          <div className="tabla"><table>
            <thead><tr><th>Nombre</th><th>Rol</th><th>Estado</th><th><span className="oculto">Acciones</span></th></tr></thead>
            <tbody>{usuarios.datos?.map((u) => (
              <tr key={u.id}>
                <td>{nombre(u.nombre, `Nombre de ${u.nombre}`, (v) => usuario(u, { nombre: v }))}</td>
                <td><select aria-label={`Rol de ${u.nombre}`} disabled={ocupado || u.id === yo.id} value={u.rol} onChange={(e) => usuario(u, { rol: e.target.value as Perfil['rol'] })}><option value="empleado">Empleado</option><option value="admin">Administrador</option></select></td>
                <td>{u.activo ? 'Activo' : <span className="ambar">Sin activar</span>}</td>
                <td className="num">{u.id === yo.id ? <span className="tenue">Tu cuenta</span> : <span className="varios">
                  {u.activo && <button className="enlace" disabled={ocupado} aria-label={`Generar nueva contraseña para ${u.nombre}`} onClick={() => setClave(u)}>Generar nueva contraseña</button>}
                  <button className="enlace" disabled={ocupado} onClick={() => usuario(u, { activo: !u.activo })}>{u.activo ? 'Desactivar' : 'Activar'}</button>
                  {!u.activo && <button className="enlace" disabled={ocupado} aria-label={`Eliminar a ${u.nombre}`} onClick={() => { if (window.confirm(`¿Eliminar la cuenta de ${u.nombre}?`)) void correr(() => eliminarCuenta(u.id), usuarios.recargar); }}>Eliminar</button>}
                </span>}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </div>
        <div className="grupo">
          <Duda sobre="Categorías" rotulo={<h2>Categorías</h2>}>Cada categoría sugiere qué datos capturar al registrar un producto. Por ejemplo, Playeras pide color y talla; Velas pide aroma. Son sugerencias: ningún dato es obligatorio y siempre se puede agregar otro.</Duda>
          <form className="fila abajo" onSubmit={agregar}>
            <Campo etiqueta="Nueva categoría" maxLength={60} value={nueva} onChange={(e) => setNueva(e.target.value)} />
            <button className="boton principal" disabled={ocupado || !nueva.trim()}>Agregar</button>
          </form>
          <div className="tabla"><table>
            <thead><tr><th>Nombre</th><th>Datos que sugiere</th><th>Estado</th><th><span className="oculto">Acciones</span></th></tr></thead>
            <tbody>{categorias.datos?.map((c) => (
              <tr key={c.id}>
                <td>{nombre(c.nombre, `Nombre de ${c.nombre}`, (v) => correr(() => cambiarCategoria(c.id, { nombre: v }), categorias.recargar))}</td>
                <td>{c.campos.join(', ') || <span className="tenue">Ninguno</span>} <button className="enlace" disabled={ocupado} aria-label={`Cambiar datos de ${c.nombre}`} onClick={() => setEditando(c)}>Cambiar</button></td>
                <td>{c.activa ? 'Activa' : <span className="tenue">Oculta</span>}</td>
                <td className="num"><button className="enlace" disabled={ocupado} onClick={() => correr(() => cambiarCategoria(c.id, { activa: !c.activa }), categorias.recargar)}>{c.activa ? 'Ocultar' : 'Mostrar'}</button></td>
              </tr>
            ))}</tbody>
          </table>{categorias.datos?.length === 0 && <p className="vacio">Agrega la primera categoría.</p>}</div>
        </div>
        <Avisos />
      </section>
      {clave && <GenerarClave titulo={`Contraseña de ${clave.nombre}`} id={clave.id} cerrar={() => setClave(null)} />}
      {editando && (
        <DatosCategoria categoria={editando} ocupado={ocupado} error={error} cerrar={() => setEditando(null)}
          guardar={async (campos) => { if (await correr(() => cambiarCategoria(editando.id, { campos }), categorias.recargar)) setEditando(null); }} />
      )}
    </>
  );
}

function DatosCategoria({ categoria, ocupado, error, cerrar, guardar }: {
  categoria: Categoria; ocupado: boolean; error: string; cerrar: () => void; guardar: (campos: string[]) => void;
}) {
  const [campos, setCampos] = useState(categoria.campos);
  const [otro, setOtro] = useState('');
  const opciones = [...DATOS_COMUNES, ...campos.filter((c) => !DATOS_COMUNES.includes(c))];
  const lleno = campos.length >= MAX_DATOS;
  function agregar(e: FormEvent) {
    e.preventDefault();
    const v = otro.trim();
    if (!v || lleno) return;
    const comun = opciones.find((o) => mismoDato(o, v)) ?? v;
    if (!campos.includes(comun)) setCampos((c) => [...c, comun]);
    setOtro('');
  }
  return (
    <Dialogo titulo={`Datos de ${categoria.nombre}`} cerrar={cerrar} bloqueado={ocupado}>
      <p className="tenue">Elige lo que distingue a un producto de otro en esta categoría. Se pedirán en este orden.</p>
      <div className="casillas">
        {opciones.map((o) => (
          <label className="casilla" key={o}>
            <input type="checkbox" checked={campos.includes(o)} disabled={lleno && !campos.includes(o)}
              onChange={(e) => setCampos((c) => (e.target.checked ? [...c, o] : c.filter((x) => x !== o)))} />{o}
          </label>
        ))}
      </div>
      <form className="fila abajo" onSubmit={agregar}>
        <Campo etiqueta="Otro dato" maxLength={30} value={otro} onChange={(e) => setOtro(e.target.value)} />
        <button className="boton" disabled={!otro.trim() || lleno}>Agregar</button>
      </form>
      <p className="tenue">{campos.length ? `Orden: ${campos.join(', ')}.` : 'Sin datos sugeridos.'}{lleno && ` Máximo ${MAX_DATOS}.`}</p>
      <Aviso>{error}</Aviso>
      <button className="boton principal grande" disabled={ocupado} onClick={() => guardar(campos)}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
    </Dialogo>
  );
}

function Avisos() {
  const { datos, error } = useConsulta(leerAjustes, []);
  return (
    <div className="grupo">
      <Duda sobre="Avisos" rotulo={<h2>Avisos</h2>}>El sistema avisa cuando un precio deja poca ganancia o un producto no se vende. Nunca impide guardar ni cobrar; solo pide revisar.</Duda>
      <Aviso>{error}</Aviso>
      {datos && <FormAvisos inicio={datos} />}
    </div>
  );
}

function FormAvisos({ inicio }: { inicio: Ajustes }) {
  const [margen, setMargen] = useState(String(inicio.margen_minimo));
  const [dias, setDias] = useState(String(inicio.dias_sin_venta));
  const [estado, setEstado] = useState<{ bien: boolean; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  async function guardar(e: FormEvent) {
    e.preventDefault();
    const m = leerEntero(margen);
    const d = leerEntero(dias);
    if (m === null || m > 90) return setEstado({ bien: false, texto: 'La ganancia mínima va de 0 a 90.' });
    if (d === null || d < 7 || d > 365) return setEstado({ bien: false, texto: 'Los días sin venta van de 7 a 365.' });
    setOcupado(true);
    try {
      await guardarAjustes({ margen_minimo: m, dias_sin_venta: d });
      setEstado({ bien: true, texto: 'Avisos guardados.' });
    } catch (x) {
      setEstado({ bien: false, texto: mensaje(x) });
    } finally {
      setOcupado(false);
    }
  }
  return (
    <form className="formulario avisos" onSubmit={guardar}>
      <div className="dos">
        <Campo etiqueta="Ganancia mínima (%)" inputMode="numeric" value={margen} onChange={(e) => { setMargen(e.target.value); setEstado(null); }}
          duda="Avisa si de cada venta queda menos de este porcentaje. Con 15, un producto de $100 debe dejar al menos $15. Con 0, solo avisa cuando no hay ganancia o hay pérdida." />
        <Campo etiqueta="Días sin venta" inputMode="numeric" value={dias} onChange={(e) => { setDias(e.target.value); setEstado(null); }}
          duda="Un producto con existencia que no se vende en estos días aparece en Reportes, en Por revisar." />
      </div>
      {estado && <Aviso tipo={estado.bien ? 'bien' : 'error'}>{estado.texto}</Aviso>}
      <button className="boton principal izquierda" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar avisos'}</button>
    </form>
  );
}
