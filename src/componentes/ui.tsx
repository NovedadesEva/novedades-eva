import { useEffect, useId, useRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { nombreCompleto } from '../servicios/productos';

export function Campo({ etiqueta, ayuda, children, ...p }: Omit<InputHTMLAttributes<HTMLInputElement>, 'children'> & { etiqueta: string; ayuda?: string; children?: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      {children ? children(id) : <input id={id} aria-describedby={ayuda ? `${id}-a` : undefined} {...p} />}
      {ayuda && <small id={`${id}-a`}>{ayuda}</small>}
    </div>
  );
}

export function Aviso({ tipo = 'error', children }: { tipo?: 'error' | 'bien' | 'nota'; children: ReactNode }) {
  if (!children) return null;
  return <div className={`aviso ${tipo}`} role={tipo === 'error' ? 'alert' : 'status'}>{children}</div>;
}

// Operación que se quedó a medias por falta de conexión.
export function Pendiente({ que, ocupado, error, reintentar }: { que: string; ocupado: boolean; error: string; reintentar: () => void }) {
  return (
    <div className="aviso error" role="alert">
      <strong>No sabemos si {que} quedó registrada.</strong>
      <span>{error || 'Se cortó la conexión.'} No la captures otra vez: al reintentar no se duplica.</span>
      <button className="boton" disabled={ocupado} onClick={reintentar}>{ocupado ? 'Verificando…' : 'Reintentar'}</button>
    </div>
  );
}

export function Dialogo({ titulo, cerrar, bloqueado, children }: { titulo: string; cerrar: () => void; bloqueado?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); if (!bloqueado) cerrar(); }}>
      <div className="dialogo-titulo">
        <h2 id={id}>{titulo}</h2>
        <button className="enlace" type="button" disabled={bloqueado} onClick={cerrar}>Cerrar</button>
      </div>
      {children}
    </dialog>
  );
}

export function NombreProducto({ p }: { p: { nombre: string; variante: string } }) {
  return <span title={nombreCompleto(p)}><b>{p.nombre}</b>{p.variante && <span className="tenue">, {p.variante}</span>}</span>;
}

export function Renglon({ a, b, clase = '' }: { a: ReactNode; b: ReactNode; clase?: string }) {
  return <div className={`renglon ${clase}`}><span>{a}</span><span>{b}</span></div>;
}
