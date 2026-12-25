import { forwardRef, useId, useImperativeHandle, useRef, useState } from 'react';
import { dinero } from '../lib/formato';
import { mensaje } from '../lib/supabase';
import { porCodigo, porNombre, type Producto } from '../servicios/productos';
import { NombreProducto } from './ui';

export interface Escaner { enfocar: () => void; procesar: (texto: string) => void }

// La pistola escribe el código y manda Enter. Cada lectura se forma en una fila para que
// disparar rápido no pierda ninguna, aunque la red vaya lenta.
export const BuscadorEscaner = forwardRef<Escaner, {
  etiqueta: string; elegir: (p: Producto) => void; deshabilitado?: boolean; autoFocus?: boolean;
}>(function BuscadorEscaner({ etiqueta, elegir, deshabilitado, autoFocus }, ref) {
  const id = useId();
  const entrada = useRef<HTMLInputElement>(null);
  const fila = useRef(Promise.resolve());
  const alElegir = useRef(elegir);
  alElegir.current = elegir;
  const [texto, setTexto] = useState('');
  const [aviso, setAviso] = useState<{ texto: string; mal?: boolean }>({ texto: '' });
  const [opciones, setOpciones] = useState<Producto[]>([]);

  async function buscar(t: string) {
    try {
      const exacto = await porCodigo(t);
      if (exacto) return tomar(exacto);
      const lista = /^\d{8,}$/.test(t) ? [] : await porNombre(t);
      setOpciones(lista);
      setAviso(lista.length ? { texto: 'Elige un producto:' } : { texto: `No existe "${t}".`, mal: true });
    } catch (e) {
      setAviso({ texto: `${mensaje(e)} No se agregó "${t}".`, mal: true });
    }
  }
  function tomar(p: Producto) {
    alElegir.current(p);
    setOpciones([]);
    setAviso({ texto: `Agregado: ${p.nombre}${p.variante ? `, ${p.variante}` : ''}` });
  }
  function procesar(t: string) {
    const limpio = t.trim();
    if (limpio) fila.current = fila.current.then(() => buscar(limpio));
  }
  useImperativeHandle(ref, () => ({ enfocar: () => entrada.current?.focus(), procesar }));

  return (
    <div className="campo escaner">
      <label htmlFor={id}>{etiqueta}</label>
      <input id={id} ref={entrada} value={texto} disabled={deshabilitado} autoFocus={autoFocus} autoComplete="off" spellCheck={false}
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          procesar(texto);
          setTexto('');
        }} />
      <div className={aviso.mal ? 'estado mal' : 'estado'} role="status">{aviso.texto}</div>
      {opciones.length > 0 && (
        <ul className="opciones">
          {opciones.map((p) => (
            <li key={p.id}>
              <button type="button" disabled={deshabilitado} onClick={() => { tomar(p); entrada.current?.focus(); }}>
                <span>{p.codigo}</span><NombreProducto p={p} /><span>{p.existencia} pzas</span><span>{dinero(p.precio)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
});
