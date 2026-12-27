import { useState, type FormEvent } from 'react';
import { ClaveNueva } from '../componentes/ClaveNueva';
import { Manzana } from '../componentes/Manzana';
import { Aviso, Campo } from '../componentes/ui';
import { mensaje, supabase } from '../lib/supabase';
import { crearCuenta } from '../servicios/usuarios';

export default function Login() {
  const [creando, setCreando] = useState(false);
  const [correo, setCorreo] = useState('');
  return (
    <div className="entrada">
      <div className="entrada-marca"><Manzana /><h1><span>Zapatería y Novedades</span> Eva</h1></div>
      {creando
        ? <Crear correo={correo} setCorreo={setCorreo} volver={() => setCreando(false)} />
        : <Entrar correo={correo} setCorreo={setCorreo} crear={() => setCreando(true)} />}
    </div>
  );
}

interface ConCorreo { correo: string; setCorreo: (v: string) => void }

function Entrar({ correo, setCorreo, crear }: ConCorreo & { crear: () => void }) {
  const [clave, setClave] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function entrar(e: FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setError('');
    const { error: err } = await supabase.auth.signInWithPassword({ email: correo.trim(), password: clave.trim() });
    setOcupado(false);
    if (err) setError(err.code === 'invalid_credentials' ? 'Correo o contraseña incorrectos.' : err.status === 429 ? 'Demasiados intentos. Espera un momento.' : 'No se pudo entrar. Revisa la conexión.');
  }
  return (
    <form className="papel" onSubmit={entrar}>
      <h2>Iniciar sesión</h2>
      <Campo etiqueta="Correo" type="email" autoComplete="username" required autoFocus value={correo} onChange={(e) => setCorreo(e.target.value)} />
      <Campo etiqueta="Contraseña" type="password" autoComplete="current-password" required value={clave} onChange={(e) => setClave(e.target.value)}
        ayuda="Si la olvidaste, un administrador puede generar otra." />
      <Aviso>{error}</Aviso>
      <div className="acciones">
        <button className="boton principal grande" disabled={ocupado}>{ocupado ? 'Entrando…' : 'Entrar'}</button>
        <button type="button" className="enlace" onClick={crear}>Crear cuenta</button>
      </div>
    </form>
  );
}

function Crear({ correo, setCorreo, volver }: ConCorreo & { volver: () => void }) {
  const [nombre, setNombre] = useState('');
  const [clave, setClave] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function crear(e: FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setError('');
    try {
      setClave(await crearCuenta(nombre, correo));
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setOcupado(false);
    }
  }
  if (clave) {
    return (
      <div className="papel">
        <h2>Cuenta creada</h2>
        <ClaveNueva clave={clave} />
        <p>Avisa a un administrador para que la active. Hasta entonces no podrás ver el sistema.</p>
        <button className="boton principal grande" onClick={volver}>Ya la guardé</button>
      </div>
    );
  }
  return (
    <form className="papel" onSubmit={crear}>
      <h2>Crear cuenta</h2>
      <Campo etiqueta="Nombre completo" autoComplete="name" maxLength={60} required autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} />
      <Campo etiqueta="Correo" type="email" autoComplete="email" maxLength={120} required value={correo} onChange={(e) => setCorreo(e.target.value)}
        ayuda="El sistema te dará la contraseña al terminar." />
      <Aviso>{error}</Aviso>
      <div className="acciones">
        <button className="boton principal grande" disabled={ocupado}>{ocupado ? 'Creando…' : 'Crear cuenta'}</button>
        <button type="button" className="enlace" disabled={ocupado} onClick={volver}>Ya tengo cuenta</button>
      </div>
    </form>
  );
}
