import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { mensaje, pedir, supabase } from './supabase';

export interface Perfil { id: string; nombre: string; rol: 'admin' | 'empleado'; activo: boolean }
interface Valor {
  cargando: boolean;
  sesion: Session | null;
  perfil: Perfil | null;
  error: string;
  esAdmin: boolean;
  recargar: () => void;
}
const Contexto = createContext<Valor | null>(null);

export function ProveedorSesion({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<Session | null | undefined>(undefined);
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [error, setError] = useState('');
  const [vuelta, setVuelta] = useState(0);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSesion(data.session), () => setSesion(null));
    const { data } = supabase.auth.onAuthStateChange((_evento, s) => setSesion(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const id = sesion?.user.id;
  useEffect(() => {
    let vigente = true;
    setPerfil(null);
    setError('');
    if (id) {
      pedir<Perfil>(supabase.from('perfiles').select('id,nombre,rol,activo').eq('id', id).single()).then(
        (p) => { if (vigente) setPerfil(p); },
        (e) => { if (vigente) setError(mensaje(e)); },
      );
    }
    return () => { vigente = false; };
  }, [id, vuelta]);

  return (
    <Contexto.Provider value={{
      cargando: sesion === undefined || (!!id && perfil?.id !== id && !error),
      sesion: sesion ?? null, perfil, error, esAdmin: perfil?.rol === 'admin',
      recargar: () => setVuelta((v) => v + 1),
    }}>
      {children}
    </Contexto.Provider>
  );
}

export function useSesion(): Valor {
  const v = useContext(Contexto);
  if (!v) throw new Error('Falta ProveedorSesion');
  return v;
}
// Dentro de la app ya hay perfil cargado.
export function usePerfil(): Perfil {
  const { perfil } = useSesion();
  if (!perfil) throw new Error('Falta el perfil');
  return perfil;
}
