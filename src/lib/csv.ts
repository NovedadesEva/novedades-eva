type Celda = string | number;

function celda(v: Celda): string {
  // Un texto que empieza con =, +, - o @ se ejecutaría como fórmula al abrirlo en Excel.
  const t = typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
  return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

export function descargarCsv(nombre: string, filas: Celda[][]) {
  // El BOM hace que Excel lea bien los acentos.
  const texto = '\ufeff' + filas.map((f) => f.map(celda).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${nombre}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
