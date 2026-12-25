import { useState, type FormEvent } from 'react';
import { Encabezado } from '../componentes/Marco';
import { Aviso, Campo } from '../componentes/ui';
import { useConsulta } from '../lib/ganchos';
import { usePerfil, type Perfil } from '../lib/sesion';
import { mensaje } from '../lib/supabase';
import { cambiarCategoria, crearCategoria, listarCategorias } from '../servicios/categorias';
import { cambiarUsuario, listarUsuarios } from '../servicios/usuarios';

export default function Admin() {
  const yo = usePerfil();
  const usuarios = useConsulta(listarUsuarios, []);
  const categorias = useConsulta(listarCategorias, []);
  const [nueva, setNueva] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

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
    if (nueva.trim() && (await correr(() => crearCategoria(nueva.trim()), categorias.recargar))) setNueva('');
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
          <p className="tenue">Las cuentas nuevas se crean en Supabase, en Authentication, Users. Aparecen aquí sin activar.</p>
          <div className="tabla"><table>
            <thead><tr><th>Nombre</th><th>Rol</th><th>Estado</th><th><span className="oculto">Acciones</span></th></tr></thead>
            <tbody>{usuarios.datos?.map((u) => (
              <tr key={u.id}>
                <td>{nombre(u.nombre, `Nombre de ${u.nombre}`, (v) => usuario(u, { nombre: v }))}</td>
                <td><select aria-label={`Rol de ${u.nombre}`} disabled={ocupado || u.id === yo.id} value={u.rol} onChange={(e) => usuario(u, { rol: e.target.value as Perfil['rol'] })}><option value="empleado">Empleado</option><option value="admin">Administrador</option></select></td>
                <td>{u.activo ? 'Activo' : <span className="ambar">Sin activar</span>}</td>
                <td className="num">{u.id === yo.id ? <span className="tenue">Tu cuenta</span> : <button className="enlace" disabled={ocupado} onClick={() => usuario(u, { activo: !u.activo })}>{u.activo ? 'Desactivar' : 'Activar'}</button>}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </div>
        <div className="grupo">
          <h2>Categorías</h2>
          <form className="fila abajo" onSubmit={agregar}>
            <Campo etiqueta="Nueva categoría" maxLength={60} value={nueva} onChange={(e) => setNueva(e.target.value)} />
            <button className="boton principal" disabled={ocupado || !nueva.trim()}>Agregar</button>
          </form>
          <div className="tabla"><table>
            <thead><tr><th>Nombre</th><th>Estado</th><th><span className="oculto">Acciones</span></th></tr></thead>
            <tbody>{categorias.datos?.map((c) => (
              <tr key={c.id}>
                <td>{nombre(c.nombre, `Nombre de ${c.nombre}`, (v) => correr(() => cambiarCategoria(c.id, { nombre: v }), categorias.recargar))}</td>
                <td>{c.activa ? 'Activa' : <span className="tenue">Oculta</span>}</td>
                <td className="num"><button className="enlace" disabled={ocupado} onClick={() => correr(() => cambiarCategoria(c.id, { activa: !c.activa }), categorias.recargar)}>{c.activa ? 'Ocultar' : 'Mostrar'}</button></td>
              </tr>
            ))}</tbody>
          </table>{categorias.datos?.length === 0 && <p className="vacio">Agrega la primera categoría.</p>}</div>
        </div>
      </section>
    </>
  );
}
