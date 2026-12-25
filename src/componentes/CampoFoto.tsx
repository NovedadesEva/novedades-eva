import { useEffect, useRef, useState } from 'react';
import { comprimir } from '../lib/imagen';
import { mensaje } from '../lib/supabase';

export function CampoFoto({ actual, cambiar }: { actual: string | null; cambiar: (foto: Blob | null) => void }) {
  const camara = useRef<HTMLInputElement>(null);
  const archivo = useRef<HTMLInputElement>(null);
  const [vista, setVista] = useState<string | null>(null);
  const [estado, setEstado] = useState('');
  useEffect(() => () => { if (vista) URL.revokeObjectURL(vista); }, [vista]);

  async function tomar(f: File | undefined) {
    if (!f) return;
    setEstado('Preparando foto…');
    try {
      const foto = await comprimir(f);
      setVista(URL.createObjectURL(foto));
      cambiar(foto);
      setEstado('');
    } catch (e) {
      setEstado(mensaje(e));
    }
  }
  const entrada = (ref: typeof camara, captura: boolean, nombre: string) => (
    <input ref={ref} type="file" accept="image/*" aria-label={nombre} hidden {...(captura ? { capture: 'environment' as const } : {})}
      onChange={(e) => { void tomar(e.target.files?.[0]); e.target.value = ''; }} />
  );
  const src = vista ?? actual;
  return (
    <div className="foto">
      <div className="foto-marco">{src ? <img src={src} alt="Foto del producto" /> : 'Sin foto'}</div>
      <div>
        <button type="button" className="boton" onClick={() => camara.current?.click()}>Tomar foto</button>
        <button type="button" className="boton" onClick={() => archivo.current?.click()}>Elegir archivo</button>
        <small role="status">{estado}</small>
      </div>
      {entrada(camara, true, 'Tomar foto')}{entrada(archivo, false, 'Elegir foto')}
    </div>
  );
}
