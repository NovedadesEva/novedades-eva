import { useState } from 'react';

// La contraseña se muestra una sola vez: no queda guardada en ningún lado que se pueda leer.
export function ClaveNueva({ clave }: { clave: string }) {
  const [copiada, setCopiada] = useState('');
  async function copiar() {
    try {
      await navigator.clipboard.writeText(clave);
      setCopiada('Copiada.');
    } catch {
      setCopiada('No se pudo copiar. Anótala.');
    }
  }
  return (
    <div className="clave">
      <span>Contraseña</span>
      <output>{clave}</output>
      <button type="button" className="boton" onClick={copiar}>Copiar</button>
      <small role="status">{copiada || 'Guárdala ahora: no se vuelve a mostrar.'}</small>
    </div>
  );
}
