import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Etiqueta } from '../componentes/Etiqueta';
import { FormProducto, VACIO, type Borrador, type Entrega } from '../componentes/FormProducto';
import { Encabezado } from '../componentes/Marco';
import { Aviso, Renglon } from '../componentes/ui';
import { dinero } from '../lib/formato';
import { mensaje } from '../lib/supabase';
import { subirFoto } from '../servicios/fotos';
import { registrarMovimiento } from '../servicios/inventario';
import { crear, datosDe, porId, type Producto } from '../servicios/productos';

const duplicado = (p: Producto): Borrador => ({
  ...VACIO, nombre: p.nombre, detalles: datosDe(p), descripcion: p.descripcion, precio: String(p.precio), categoria: String(p.categoria_id ?? ''),
  minima: String(p.existencia_minima), costo: p.costo ? p.costo.toFixed(2) : '',
});

export default function ProductoNuevo() {
  const [params, setParams] = useSearchParams();
  const de = params.get('de');
  const [inicio, setInicio] = useState<Borrador | null>(de ? null : VACIO);
  const [alta, setAlta] = useState(0);
  const [original, setOriginal] = useState<string | null>(null);
  const [listo, setListo] = useState<Producto | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  // Mismos identificadores en cada reintento: nada se duplica.
  const ids = useRef({ producto: crypto.randomUUID(), movimiento: crypto.randomUUID() });
  const subida = useRef<{ foto: Blob; clave: string } | null>(null);

  useEffect(() => {
    if (!de) return;
    let vigente = true;
    porId(de).then((p) => { if (vigente) { setOriginal(p.variante); setInicio(duplicado(p)); } }, (e) => { if (vigente) setError(mensaje(e)); });
    return () => { vigente = false; };
  }, [de]);

  function otro(b: Borrador, variante: string | null = null) {
    setOriginal(variante);
    ids.current = { producto: crypto.randomUUID(), movimiento: crypto.randomUUID() };
    subida.current = null;
    setParams({}, { replace: true });
    setInicio(b);
    setListo(null);
    setError('');
    setAlta((n) => n + 1);
  }
  async function guardar(e: Entrega) {
    setOcupado(true);
    setError('');
    try {
      if (e.foto && subida.current?.foto !== e.foto) {
        subida.current = { foto: e.foto, clave: await subirFoto(ids.current.producto, e.foto) };
      }
      let p = await crear(ids.current.producto, { ...e.datos, foto_key: subida.current?.clave ?? null });
      if (e.inicial > 0) {
        await registrarMovimiento({
          id: ids.current.movimiento, tipo: 'inicial', proveedor: '', nota: '',
          items: [{ id: p.id, cantidad: e.inicial, costo: e.costo }],
        });
        p = await porId(p.id);
      }
      setListo(p);
    } catch (x) {
      setError(`${mensaje(x)} Puedes volver a guardar: no se duplica.`);
    } finally {
      setOcupado(false);
    }
  }

  if (listo) {
    return (
      <>
        <Encabezado titulo="Producto registrado" />
        <section className="contenido angosto">
          {!listo.codigo_fabricante && <Etiqueta p={listo} />}
          <div className="lista">
            <Renglon a="Código" b={listo.codigo} />
            {listo.codigo_fabricante && <Renglon a="Código de fábrica" b={listo.codigo_fabricante} />}
            <Renglon a="Precio de venta" b={dinero(listo.precio)} />
            <Renglon a="Existencia" b={`${listo.existencia} piezas`} />
            <Renglon a="Etiqueta" b={listo.codigo_fabricante ? 'No necesita, ya trae código' : 'Pendiente de imprimir'} />
          </div>
          <div className="acciones">
            <button className="boton principal grande" autoFocus onClick={() => otro({ ...VACIO, categoria: String(listo.categoria_id ?? '') })}>Registrar otro</button>
            <button className="boton grande" onClick={() => otro(duplicado(listo), listo.variante)}>Duplicar con otra variante</button>
            <Link className="enlace" to="/productos">Ir a productos</Link>
          </div>
        </section>
      </>
    );
  }
  return (
    <>
      <Encabezado titulo="Nuevo producto"><Link className="boton" to="/productos">Cancelar</Link></Encabezado>
      <section className="contenido angosto">
        {inicio ? <FormProducto key={alta} inicio={inicio} foto={null} alta original={original} ocupado={ocupado} error={error} guardar={guardar} /> : <Aviso>{error}</Aviso>}
      </section>
    </>
  );
}
