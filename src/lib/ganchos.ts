import { useCallback, useEffect, useRef, useState } from 'react';
import { ErrorApp, mensaje } from './supabase';

function leer<T>(clave: string, inicial: T): T {
  try {
    const t = localStorage.getItem(clave);
    return t ? (JSON.parse(t) as T) : inicial;
  } catch {
    return inicial;
  }
}
function guardar(clave: string, valor: unknown) {
  try {
    if (valor === null) localStorage.removeItem(clave);
    else localStorage.setItem(clave, JSON.stringify(valor));
  } catch {
    // Sin almacenamiento la app sigue funcionando; solo no recuerda tras recargar.
  }
}

// Estado que sobrevive a recargar la página.
export function useGuardado<T>(clave: string, inicial: T) {
  const [valor, setValor] = useState<T>(() => leer(clave, inicial));
  useEffect(() => guardar(clave, valor), [clave, valor]);
  return [valor, setValor] as const;
}

// Consulta que se repite al cambiar "deps" e ignora respuestas viejas.
export function useConsulta<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [datos, setDatos] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    let vigente = true;
    setCargando(true);
    fn().then(
      (d) => { if (vigente) { setDatos(d); setError(''); setCargando(false); } },
      (e) => { if (vigente) { setError(mensaje(e)); setCargando(false); } },
    );
    return () => { vigente = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, vuelta]);
  const recargar = useCallback(() => setVuelta((v) => v + 1), []);
  return { datos, error, cargando, recargar, setDatos };
}

// Operaciones que mueven dinero o inventario. Si la red se cae a medio camino, la operación
// queda pendiente con sus mismos datos e identificador: reintentarla nunca la duplica.
export function useOperacion<A, R>(clave: string, fn: (args: A, reintento: boolean) => Promise<R>) {
  const [pendiente, setPendiente] = useState<A | null>(() => leer<A | null>(clave, null));
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const enCurso = useRef(false);
  const incierto = useRef(pendiente !== null);

  async function correr(args: A, reintento: boolean): Promise<{ r: R; args: A } | null> {
    if (enCurso.current) return null;
    enCurso.current = true;
    setOcupado(true);
    setError('');
    guardar(clave, args);
    try {
      const r = await fn(args, reintento);
      guardar(clave, null);
      incierto.current = false;
      setPendiente(null);
      return { r, args };
    } catch (e) {
      if (e instanceof ErrorApp && (e.incierto || (reintento && e.message.startsWith('Tu sesión')))) {
        incierto.current = true;
        setPendiente(args);
      } else {
        guardar(clave, null);
        incierto.current = false;
        setPendiente(null);
      }
      setError(mensaje(e));
      return null;
    } finally {
      enCurso.current = false;
      setOcupado(false);
    }
  }
  return {
    pendiente, ocupado, error, setError,
    quedoIncierto: () => incierto.current,
    ejecutar: (args: A) => correr(args, false),
    reintentar: () => (pendiente ? correr(pendiente, true) : Promise.resolve(null)),
  };
}

export function useEspera<T>(valor: T, ms = 250): T {
  const [v, setV] = useState(valor);
  useEffect(() => {
    const t = setTimeout(() => setV(valor), ms);
    return () => clearTimeout(t);
  }, [valor, ms]);
  return v;
}
