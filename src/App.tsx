import { Navigate, Route, Routes } from 'react-router-dom';
import { Marco } from './componentes/Marco';
import { useSesion } from './lib/sesion';
import { supabase } from './lib/supabase';
import Admin from './paginas/Admin';
import Caja from './paginas/Caja';
import Etiquetas from './paginas/Etiquetas';
import Inventario from './paginas/Inventario';
import Login from './paginas/Login';
import ProductoEditar from './paginas/ProductoEditar';
import ProductoNuevo from './paginas/ProductoNuevo';
import Productos from './paginas/Productos';
import Reportes from './paginas/Reportes';

export default function App() {
  const { cargando, sesion, perfil, error, esAdmin, recargar } = useSesion();
  if (cargando) return <div className="centro">Cargando…</div>;
  if (!sesion) return <Login />;
  if (!perfil || !perfil.activo) {
    return (
      <div className="centro">
        <div className="tarjeta">
          <h1>{error ? 'No se pudo entrar' : 'Cuenta sin activar'}</h1>
          <p>{error || 'Pide a un administrador que active tu usuario.'}</p>
          <div className="fila">
            <button className="boton principal" onClick={recargar}>Volver a intentar</button>
            <button className="boton" onClick={() => supabase.auth.signOut({ scope: 'local' })}>Salir</button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <Routes>
      <Route element={<Marco />}>
        <Route index element={<Navigate to="/caja" replace />} />
        <Route path="caja" element={<Caja />} />
        <Route path="productos" element={<Productos />} />
        <Route path="productos/nuevo" element={<ProductoNuevo />} />
        <Route path="productos/:id" element={<ProductoEditar />} />
        <Route path="inventario" element={<Inventario />} />
        <Route path="etiquetas" element={<Etiquetas />} />
        {esAdmin && <Route path="reportes" element={<Reportes />} />}
        {esAdmin && <Route path="administracion" element={<Admin />} />}
        <Route path="*" element={<Navigate to="/caja" replace />} />
      </Route>
    </Routes>
  );
}
