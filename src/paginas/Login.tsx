import { useState, type FormEvent } from 'react';
import { Aviso, Campo } from '../componentes/ui';
import { TIENDA } from '../config';
import { supabase } from '../lib/supabase';

export default function Login() {
  const [correo, setCorreo] = useState('');
  const [clave, setClave] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function entrar(e: FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setError('');
    const { error: err } = await supabase.auth.signInWithPassword({ email: correo.trim(), password: clave });
    setOcupado(false);
    if (err) setError(err.code === 'invalid_credentials' ? 'Correo o contraseña incorrectos.' : err.status === 429 ? 'Demasiados intentos. Espera un momento.' : 'No se pudo entrar. Revisa la conexión.');
  }
  return (
    <div className="centro oscuro">
      <form className="tarjeta" onSubmit={entrar}>
        <div><h1>{TIENDA}</h1><p className="tenue">Punto de venta</p></div>
        <Campo etiqueta="Correo" type="email" autoComplete="username" required autoFocus value={correo} onChange={(e) => setCorreo(e.target.value)} />
        <Campo etiqueta="Contraseña" type="password" autoComplete="current-password" required value={clave} onChange={(e) => setClave(e.target.value)} />
        <Aviso>{error}</Aviso>
        <button className="boton principal grande" disabled={ocupado}>{ocupado ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </div>
  );
}
