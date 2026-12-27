import { useState } from 'react';
import { mensaje } from '../lib/supabase';
import { generarClave } from '../servicios/usuarios';
import { ClaveNueva } from './ClaveNueva';
import { Aviso, Dialogo } from './ui';

export function GenerarClave({ titulo, detalle, id, propia, cerrar }: {
  titulo: string; detalle?: string; id: string; propia?: boolean;
  // Recibe si la contraseña cambió: la propia obliga a entrar otra vez.
  cerrar: (cambio: boolean) => void;
}) {
  const [clave, setClave] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function generar() {
    setOcupado(true);
    setError('');
    try {
      setClave(await generarClave(id));
    } catch (e) {
      setError(mensaje(e));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <Dialogo titulo={titulo} cerrar={() => cerrar(!!clave)} bloqueado={ocupado || !!clave}>
      {detalle && <p className="tenue">{detalle}</p>}
      {clave ? (
        <>
          <ClaveNueva clave={clave} />
          <p>{propia ? 'Al continuar se cierra tu sesión y entras con la nueva.' : 'Dásela a esa persona. La anterior ya no sirve.'}</p>
          <button className="boton principal grande" onClick={() => cerrar(true)}>Ya la guardé</button>
        </>
      ) : (
        <>
          <p>El sistema crea la contraseña nueva y la actual deja de servir.</p>
          <Aviso>{error}</Aviso>
          <button className="boton principal grande" disabled={ocupado} onClick={generar}>{ocupado ? 'Generando…' : 'Generar nueva contraseña'}</button>
        </>
      )}
    </Dialogo>
  );
}
