import { useId, useState } from 'react';
import { DATOS_COMUNES, MAX_DATOS, mismoDato } from '../servicios/categorias';
import type { Dato } from '../servicios/productos';
import { Duda } from './ui';

// Primero los datos que sugiere la categoría; luego los que ya tenían algo escrito o se agregaron a mano.
export function ordenarDatos(datos: Dato[], sugeridos: string[]): Dato[] {
  const propios = sugeridos.map((nombre) => datos.find((d) => mismoDato(d.nombre, nombre)) ?? { nombre, valor: '' });
  return [...propios, ...datos.filter((d) => d.valor.trim() && !sugeridos.some((s) => mismoDato(s, d.nombre)))];
}

export function CamposDatos({ datos, sugeridos, hayCategoria, cambiar }: {
  datos: Dato[]; sugeridos: string[]; hayCategoria: boolean; cambiar: (d: Dato[]) => void;
}) {
  const id = useId();
  const [nuevo, setNuevo] = useState<string | null>(null);
  const [aviso, setAviso] = useState('');
  const esSugerido = (d: Dato) => sugeridos.some((s) => mismoDato(s, d.nombre));

  function agregar() {
    const nombre = nuevo?.trim();
    if (!nombre) return setNuevo(null);
    if (datos.some((d) => mismoDato(d.nombre, nombre))) return setAviso(`"${nombre}" ya está en la lista.`);
    cambiar([...datos, { nombre: DATOS_COMUNES.find((c) => mismoDato(c, nombre)) ?? nombre, valor: '' }]);
    setNuevo(null);
    setAviso('');
  }
  return (
    <div className="datos" role="group" aria-label="Datos del producto">
      <Duda sobre="Datos del producto" rotulo={<span className="rotulo">Datos del producto</span>}>
        <p>Sirven para distinguir productos parecidos. Llena solo los que apliquen: una playera lleva color y talla; una taza, quizá capacidad; una vela, aroma.</p>
        <p>La prueba: si el cliente puede preguntar "¿lo tiene en…?", escríbelo. Si todos son iguales, déjalo vacío.</p>
        <p>Si cuentas por separado el rojo y el azul, regístralos como dos productos con "Duplicar".</p>
      </Duda>
      {!datos.length && <small className="tenue">{hayCategoria ? 'Esta categoría no sugiere datos.' : 'Elige una categoría para ver sus datos sugeridos.'} Puedes agregar los que necesites.</small>}
      {datos.length > 0 && (
        <div className="dos">
          {datos.map((d, i) => (
            <div className="campo" key={d.nombre}>
              <div className="con-duda">
                <label htmlFor={`${id}-${i}`}>{d.nombre}</label>
                {!esSugerido(d) && <button type="button" className="enlace" aria-label={`Quitar ${d.nombre}`} onClick={() => cambiar(datos.filter((x) => x !== d))}>Quitar</button>}
              </div>
              <input id={`${id}-${i}`} maxLength={60} value={d.valor} onChange={(e) => cambiar(datos.map((x) => (x === d ? { ...x, valor: e.target.value } : x)))} />
            </div>
          ))}
        </div>
      )}
      {nuevo === null ? (
        datos.length < MAX_DATOS && <button type="button" className="enlace izquierda" onClick={() => setNuevo('')}>+ Agregar otro dato</button>
      ) : (
        <div className="fila abajo">
          <div className="campo">
            <label htmlFor={`${id}-n`}>¿Qué dato quieres agregar?</label>
            <input id={`${id}-n`} list={`${id}-l`} maxLength={30} autoFocus autoComplete="off" placeholder="Material, modelo…" value={nuevo}
              onChange={(e) => { setNuevo(e.target.value); setAviso(''); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); agregar(); } }} />
            <datalist id={`${id}-l`}>{DATOS_COMUNES.filter((c) => !datos.some((d) => mismoDato(d.nombre, c))).map((c) => <option key={c} value={c} />)}</datalist>
          </div>
          <button type="button" className="boton" onClick={agregar}>Agregar</button>
          <button type="button" className="enlace" onClick={() => { setNuevo(null); setAviso(''); }}>Cancelar</button>
        </div>
      )}
      {aviso && <small className="rojo" role="alert">{aviso}</small>}
    </div>
  );
}
