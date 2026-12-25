import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { TIENDA } from '../config';
import { usePerfil } from '../lib/sesion';
import { supabase } from '../lib/supabase';
import { contarPendientes } from '../servicios/etiquetas';

const ICONOS: Record<string, string> = {
  caja: 'M3 5h2l2 10h10l2-7H6M9 19h.01M16 19h.01',
  productos: 'M4 7l8-4 8 4v10l-8 4-8-4zM4 7l8 4 8-4M12 11v10',
  inventario: 'M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3',
  etiquetas: 'M4 6v12M7 6v12M11 6v12M14 6v12M17 6v12M20 6v12',
  reportes: 'M4 20h16M7 20v-7M12 20V5M17 20v-10',
  administracion: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c1-4 4-5 8-5s7 1 8 5',
};

export function Marco() {
  const perfil = usePerfil();
  const { pathname } = useLocation();
  const [pendientes, setPendientes] = useState(0);
  useEffect(() => {
    let vigente = true;
    const contar = () => contarPendientes().then((n) => { if (vigente) setPendientes(n); }, () => {});
    contar();
    window.addEventListener('etiquetas', contar);
    return () => { vigente = false; window.removeEventListener('etiquetas', contar); };
  }, [pathname]);

  const enlace = (ruta: string, texto: string, extra?: ReactNode) => (
    <NavLink to={`/${ruta}`}>
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d={ICONOS[ruta]} /></svg>
      <span>{texto}</span>{extra}
    </NavLink>
  );
  return (
    <div className="marco">
      <aside className="lateral">
        <div className="marca"><strong>{TIENDA}</strong><small>Punto de venta</small></div>
        <nav aria-label="Principal">
          {enlace('caja', 'Caja')}
          {enlace('productos', 'Productos')}
          {enlace('inventario', 'Inventario')}
          {enlace('etiquetas', 'Etiquetas', pendientes > 0 && <small aria-label={`${pendientes} pendientes`}>{pendientes}</small>)}
          {perfil.rol === 'admin' && enlace('reportes', 'Reportes')}
          {perfil.rol === 'admin' && enlace('administracion', 'Administración')}
        </nav>
        <div className="usuario">
          <div><span>{perfil.nombre || 'Usuario'}</span><small>{perfil.rol === 'admin' ? 'Administrador' : 'Empleado'}</small></div>
          <button onClick={() => supabase.auth.signOut({ scope: 'local' })}>Salir</button>
        </div>
      </aside>
      <main><Outlet /></main>
    </div>
  );
}

export function Encabezado({ titulo, children }: { titulo: string; children?: ReactNode }) {
  useEffect(() => { document.title = `${titulo} | ${TIENDA}`; }, [titulo]);
  return <header className="encabezado"><h1>{titulo}</h1><div className="fila">{children}</div></header>;
}
