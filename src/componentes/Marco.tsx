import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { TIENDA } from '../config';
import { usePerfil } from '../lib/sesion';
import { supabase } from '../lib/supabase';
import { contarPendientes } from '../servicios/etiquetas';
import { GenerarClave } from './GenerarClave';
import { Manzana } from './Manzana';

export function Marco() {
  const perfil = usePerfil();
  const { pathname } = useLocation();
  const [pendientes, setPendientes] = useState(0);
  const [cuenta, setCuenta] = useState(false);
  const salir = () => supabase.auth.signOut({ scope: 'local' });
  useEffect(() => {
    let vigente = true;
    const contar = () => contarPendientes().then((n) => { if (vigente) setPendientes(n); }, () => {});
    contar();
    window.addEventListener('etiquetas', contar);
    return () => { vigente = false; window.removeEventListener('etiquetas', contar); };
  }, [pathname]);

  // En celular el menú se desliza: la sección abierta siempre queda a la vista.
  const menu = useRef<HTMLElement>(null);
  useEffect(() => {
    const m = menu.current;
    const a = m?.querySelector<HTMLElement>('.active');
    if (m && a) m.scrollLeft = a.offsetLeft - m.offsetLeft - (m.clientWidth - a.offsetWidth) / 2;
  }, [pathname, pendientes]);

  const enlace = (ruta: string, texto: string, extra?: ReactNode) => <NavLink to={`/${ruta}`}>{texto}{extra}</NavLink>;
  return (
    <div className="marco">
      <div className="barra">
        <div className="marca"><Manzana /><div><small>Zapatería y Novedades</small><strong>Eva</strong></div></div>
        <nav ref={menu} aria-label="Principal">
          {enlace('caja', 'Caja')}
          {enlace('productos', 'Productos')}
          {enlace('inventario', 'Inventario')}
          {enlace('etiquetas', 'Etiquetas', pendientes > 0 && <b aria-label={`${pendientes} pendientes`}>{pendientes}</b>)}
          {perfil.rol === 'admin' && enlace('reportes', 'Reportes')}
          {perfil.rol === 'admin' && enlace('administracion', 'Administración')}
        </nav>
        <div className="usuario">
          <button className="nombre" title="Mi cuenta" aria-label={`Mi cuenta: ${perfil.nombre || 'Usuario'}`} onClick={() => setCuenta(true)}>{perfil.nombre || 'Usuario'}</button>
          <button onClick={salir}>Salir</button>
        </div>
      </div>
      {cuenta && <GenerarClave titulo="Mi cuenta" detalle={`${perfil.nombre}, ${perfil.rol === 'admin' ? 'administrador' : 'empleado'}`} id={perfil.id} propia
        cerrar={(cambio) => { setCuenta(false); if (cambio) void salir(); }} />}
      <main><Outlet /></main>
    </div>
  );
}

// Franja roja de cada pantalla. "centro" es para lo que se usa a cada momento, como el escáner de la caja.
export function Encabezado({ titulo, detalle, centro, children }: { titulo: string; detalle?: string; centro?: ReactNode; children?: ReactNode }) {
  useEffect(() => { document.title = `${titulo} | ${TIENDA}`; }, [titulo]);
  return (
    <header className={centro ? 'encabezado con-centro' : 'encabezado'}>
      <div className="sello"><Manzana /></div>
      <div className="titulo"><h1>{titulo}</h1>{detalle && <span>{detalle}</span>}</div>
      {centro}
      <div className="fila">{children}</div>
    </header>
  );
}
