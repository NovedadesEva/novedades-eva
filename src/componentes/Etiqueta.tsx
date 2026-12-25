import { ETIQUETA } from '../config';
import { trazoCodigo } from '../lib/codigo';
import { dinero } from '../lib/formato';

export interface DatosEtiqueta { codigo: string; nombre: string; variante: string; precio: number }

// Se dibuja en milímetros reales, dentro de un SVG, para que pantalla y papel sean idénticos.
export function Etiqueta({ p, conPrecio = true }: { p: DatosEtiqueta; conPrecio?: boolean }) {
  const { ancho, alto, modulo } = ETIQUETA;
  const { trazo, modulos } = trazoCodigo(p.codigo);
  const barras = modulos * modulo;
  const disponible = ancho - 4 - (conPrecio ? 14 : 0);
  const corta = (t: string, tam: number) => {
    const max = Math.floor(disponible / (tam * 0.53));
    return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
  };
  return (
    <svg className="etiqueta" viewBox={`0 0 ${ancho} ${alto}`} role="img" aria-label={`Etiqueta ${p.codigo}, ${p.nombre} ${p.variante}`}>
      <rect width={ancho} height={alto} fill="#fff" />
      <text x="2" y="4.2" fontSize="2.9" fontWeight="600">{corta(p.nombre, 2.9)}</text>
      <text x="2" y="7.4" fontSize="2.6">{corta(p.variante, 2.6)}</text>
      {conPrecio && <text x={ancho - 2} y="5" fontSize="3.8" fontWeight="600" textAnchor="end">{dinero(p.precio)}</text>}
      <path d={trazo} transform={`translate(${(ancho - barras) / 2} 8.8) scale(${modulo} ${alto - 13.6})`} shapeRendering="crispEdges" />
      <text x={ancho / 2} y={alto - 1.4} fontSize="2.9" textAnchor="middle" letterSpacing=".25">{p.codigo}</text>
    </svg>
  );
}
