import { useEffect, useId, useLayoutEffect, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { nombreCompleto } from '../servicios/productos';
import { Manzana } from './Manzana';

// "?" que explica al pasar el mouse. Con teclado aparece al enfocarlo; en celular, donde no hay mouse, al tocarlo.
export function Duda({ sobre, children, rotulo }: { sobre: string; children: ReactNode; rotulo: ReactNode }) {
  const id = useId();
  const boton = useRef<HTMLButtonElement>(null);
  const globo = useRef<HTMLDivElement>(null);
  const tactil = useRef(false);
  const [abierta, setAbierta] = useState(false);

  // Se acomoda junto al botón sin salirse de la pantalla.
  useLayoutEffect(() => {
    const b = boton.current?.getBoundingClientRect();
    const g = globo.current;
    if (!abierta || !b || !g) return;
    const cabeAbajo = b.bottom + g.offsetHeight + 8 <= window.innerHeight;
    g.style.top = `${cabeAbajo ? b.bottom : Math.max(8, b.top - g.offsetHeight)}px`;
    g.style.left = `${Math.max(8, Math.min(b.left - 12, document.documentElement.clientWidth - g.offsetWidth - 8))}px`;
    const cerrar = () => setAbierta(false);
    window.addEventListener('scroll', cerrar, true);
    return () => window.removeEventListener('scroll', cerrar, true);
  }, [abierta]);

  return (
    <div className="con-duda">
      {rotulo}
      <span onPointerEnter={(e) => { if (e.pointerType === 'mouse') setAbierta(true); }} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setAbierta(false); }}>
        <button ref={boton} type="button" className="duda" aria-label={`Ayuda: ${sobre}`} aria-describedby={abierta ? id : undefined}
          onPointerDown={(e) => { tactil.current = e.pointerType !== 'mouse'; }}
          onClick={() => { if (tactil.current) setAbierta((a) => !a); }}
          onFocus={(e) => { if (!tactil.current && e.target.matches(':focus-visible')) setAbierta(true); }}
          onBlur={() => { tactil.current = false; setAbierta(false); }}>?</button>
        {abierta && <div ref={globo} id={id} role="tooltip" className="explicacion">{children}</div>}
      </span>
    </div>
  );
}

export function Campo({ etiqueta, ayuda, duda, children, ...p }: Omit<InputHTMLAttributes<HTMLInputElement>, 'children'> & { etiqueta: string; ayuda?: string; duda?: ReactNode; children?: (id: string) => ReactNode }) {
  const id = useId();
  const rotulo = <label htmlFor={id}>{etiqueta}</label>;
  return (
    <div className="campo">
      {duda ? <Duda sobre={etiqueta} rotulo={rotulo}>{duda}</Duda> : rotulo}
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

export function Dialogo({ titulo, cerrar, bloqueado, ancho, children }: { titulo: string; cerrar: () => void; bloqueado?: boolean; ancho?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} className={ancho ? 'ancho' : undefined} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); if (!bloqueado) cerrar(); }}>
      <div className="dialogo-titulo">
        <h2 id={id}>{titulo}</h2>
        <button className="enlace" type="button" disabled={bloqueado} onClick={cerrar}>Cerrar</button>
      </div>
      {children}
    </dialog>
  );
}

export function Miniatura({ src }: { src: string | null }) {
  const [rota, setRota] = useState<string | null>(null);
  return <span className="mini">{src && src !== rota ? <img src={src} alt="" loading="lazy" decoding="async" onError={() => setRota(src)} /> : <Manzana />}</span>;
}

export function NombreProducto({ p }: { p: { nombre: string; variante: string } }) {
  return <span title={nombreCompleto(p)}><b>{p.nombre}</b>{p.variante && <span className="tenue">, {p.variante}</span>}</span>;
}

export function Renglon({ a, b, clase = '' }: { a: ReactNode; b: ReactNode; clase?: string }) {
  return <div className={`renglon ${clase}`}><span>{a}</span><span>{b}</span></div>;
}
