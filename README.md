# Zapatería y Novedades Eva

Punto de venta e inventario: productos con código de barras, entradas, ventas, caja y reportes.

**Alcance:** productos, etiquetas, inventario, ventas, devoluciones, corte de caja y reportes.
**Fuera:** facturación, venta sin internet, pagos combinados, descuentos, ticket impreso y catálogo público.

## Stack

| Pieza | Tecnología |
|---|---|
| Web | React + Vite + TypeScript |
| Hosting y API de fotos | Cloudflare Workers |
| Fotos | Cloudflare R2 |
| Datos y login | Supabase (Postgres + Auth) |
| Código de barras | Code 128, 8 dígitos (JsBarcode) |

## Correr en tu PC

Necesita Node 22 o mayor.

```powershell
npm install
npm run dev
```

Abre http://localhost:5173. **Usa la base real:** lo que registres ahí queda guardado.
Las fotos, en cambio, se guardan solo en tu PC hasta publicar. No captures fotos definitivas en local.

## Publicar

En Cloudflare: crear el bucket R2 `novedades-eva-fotos` y conectar este repositorio en Workers.
Comando de compilación: `npm run build`. Comando de despliegue: `npx wrangler deploy`.

## Estructura

```text
NovedadesEVA/
├─ database.sql              Toda la base: tablas, permisos y lógica
├─ wrangler.jsonc            Configuración de Cloudflare
├─ worker/                   Fotos (index.ts) y cuentas de usuario (cuentas.ts)
├─ public/                   Íconos, datos para instalarla en el celular y cabeceras de seguridad
└─ src/
   ├─ config.ts              Conexión, nombre de la tienda y tamaño de etiqueta
   ├─ App.tsx                Rutas y acceso
   ├─ estilos.css
   ├─ lib/                   Sesión, formatos, códigos, fotos y reintentos seguros
   ├─ servicios/             Único lugar que habla con Supabase o el Worker
   ├─ componentes/           Menú, buscador, formulario, etiqueta y diálogos
   └─ paginas/               Una por pantalla
```

## Datos

- **perfiles**: usuario, rol (`admin` o `empleado`) y si está activo.
- **categorias**: las administra el admin.
- **productos**: una fila por cada cosa que se etiqueta. Cada variante es su propia fila.
- **impresiones**: quién imprimió, qué y cuántas.
- **turnos** y **efectivo_movimientos**: apertura, retiros y corte de cada caja.
- **ventas** y **venta_detalle**: con el precio y el costo de ese momento.
- **devoluciones**: ligadas a su venta.
- **movimientos**: historial de inventario. No se edita ni se borra.

## Lógica

### Alta
1. El navegador genera el `id` (UUID) al abrir el formulario.
2. Comprime la foto a WebP, 1200 px por lado como máximo, unos 200 KB.
3. La sube a `POST /api/fotos` y recibe `foto_key`.
4. Inserta el producto. **Postgres asigna el código.**
5. Si hay existencia inicial, la registra con su costo.
6. "Registrar otro" conserva la categoría; "Duplicar" copia todo y pide cambiar al menos un dato.

Con doble clic se manda el mismo `id`, así que no se duplica el producto.

### Datos del producto
- Cada categoría sugiere datos (color, talla, aroma...). Se eligen en Administración > Categorías.
- Ninguno es obligatorio: si falta uno, la app pregunta y permite guardar así. También se puede agregar cualquier otro.
- Se guardan en `detalles`; `variante` junta los valores ("Negro, M") para etiquetas, búsqueda y tablas.

### Código
- 8 dígitos consecutivos desde `10000001`. No contiene precio ni categoría.
- Si el producto ya trae código de fábrica, se guarda en `codigo_fabricante` y la caja lee ambos.
- El código interno nunca cambia ni se reutiliza. Puede haber huecos si falla un insert; es normal.

### Etiquetas
1. Un producto nuevo entra a la cola de pendientes.
2. Se eligen productos y cantidades, y se imprime.
3. La app pregunta "¿Salieron bien?". El navegador no puede saberlo.
4. Si sí, llama a `registrar_impresion` con la versión que se imprimió.
5. Si cambia el nombre, la variante o el precio, el producto vuelve solo a la cola.
6. Los productos con código de fábrica no entran a la cola.

Etiqueta inicial: 50 x 25 mm. A 203 dpi, con barras de 3 puntos, el código mide unos 37 mm
con márgenes. Se confirma con la impresora real.

### Búsqueda y pistola
La pistola funciona como teclado: escribe el código y manda Enter. Si la tuya no manda Enter, se configura en su manual.
- Primero busca coincidencia exacta en `codigo` o `codigo_fabricante`; si no hay, busca por nombre, sin importar acentos.
- Los disparos se forman en fila: ninguno se pierde aunque la red vaya lenta.
- Si se dispara sobre "Efectivo recibido", se agrega el producto; no se toma como dinero.

### Inventario y dinero
El navegador no puede escribir existencias, costos ni ventas. Solo llama a estas funciones:

| Función | Qué hace |
|---|---|
| `registrar_movimiento` | Existencia inicial, compra, merma o ajuste |
| `abrir_turno` / `cerrar_turno` | Fondo inicial y corte con diferencia |
| `registrar_venta` | Baja existencias y guarda la venta, todo o nada |
| `registrar_devolucion` | Regresa piezas y dinero, nunca más de lo vendido |
| `registrar_efectivo` | Retiros (negativo) e ingresos al cajón |
| `resumen_turno` | Cifras del turno antes de cerrarlo |
| `reporte_ventas` | Ventas netas, costo y utilidad por día, hora de Mérida |
| `reporte_productos` | Productos con más ventas del periodo |

- Venta, devolución, movimiento y retiro llevan un `id` creado por la app. Si falla la red, se reintenta
  con el mismo `id` y no se duplica. La pantalla se bloquea hasta confirmar qué pasó, aunque se recargue.
- No se vende sin existencia. Dos cajas no pueden vender la misma última pieza.
- El precio lo pone la base. Si cambió mientras se cobraba, la venta se detiene y avisa.
- Cada compra recalcula el costo promedio. Las ventas anteriores no cambian.
- Las devoluciones regresan el dinero por la misma forma de pago y restan el día en que ocurren.
- Utilidad bruta = ventas netas menos costo. No incluye renta, sueldos ni mermas.

### Avisos
Ninguno impide trabajar. Los límites se cambian en Administración > Avisos.
- **Producto:** pérdida, sin ganancia, margen bajo con precio sugerido, cambio brusco de precio y producto repetido.
- **Compra:** costo que deja sin ganancia, costo que subió más de 20%, total capturado como costo por pieza y cantidades enormes.
- **Caja:** precio por confirmar, cambio de $1,000 o más y turno de otro día. No muestra costos, porque el cliente puede ver la pantalla.
- **Corte:** pistas cuando la diferencia coincide con lo cobrado sin efectivo o con el efectivo inicial.
- **Reportes > Por revisar:** pérdidas, margen bajo, productos sin costo y productos parados.

### Devoluciones
En Caja > Ventas y devoluciones se ve cada venta con su número. Se busca por número, por nombre o escaneando el producto.

### Fotos (Worker)
- `POST /api/fotos`: valida el token consultando el perfil propio en Supabase; exige perfil activo,
  imagen WebP o JPEG y 1 MB como máximo. Guarda en `productos/{id}/{uuid}.webp` (o `.jpg`).
- `GET /fotos/*`: lectura pública con caché. Son fotos de productos, no secretos.

### Cuentas y contraseñas
1. Cada persona usa "Crear cuenta" en la entrada, con su nombre y correo.
2. El servidor crea la contraseña y la muestra una sola vez. Nadie la escribe ni la elige.
3. La cuenta nace sin activar. Un administrador la activa o la elimina en Administración.
4. Para cambiarla: clic en tu nombre > "Generar nueva contraseña". Un administrador puede generar la de otra persona.

Usa la clave secreta de Supabase, guardada en Cloudflare como secreto `SUPABASE_SECRETA`. Sin ella, todo lo demás funciona.
El registro público de Supabase sigue cerrado. Máximo 50 cuentas y 5 solicitudes por minuto desde la misma conexión.

## Diseño

- **Letra:** Archivo, una sola familia en toda la app y en las etiquetas. Viene incluida; no se descarga de Google.
- **Franja roja** con el menú, **hoja blanca** para trabajar y **panel negro** para el total y la acción principal.
- En la hoja blanca, el rojo solo significa problema. Los botones ahí son negros.
- La manzana está en `src/componentes/Manzana.tsx`. Los colores, al inicio de `src/estilos.css`.

## Permisos

| Acción | Empleado | Admin |
|---|:-:|:-:|
| Ver, crear y editar productos | Sí | Sí |
| Imprimir etiquetas | Sí | Sí |
| Vender, devolver y registrar compras | Sí | Sí |
| Abrir y cerrar turno | El propio | Todos |
| Mermas, ajustes, reportes y límites de avisos | No | Sí |
| Dar de baja o reactivar | No | Sí |
| Categorías y usuarios | No | Sí |

Los permisos viven en la base de datos (RLS), no solo en botones escondidos.
Un usuario nuevo nace inactivo y no ve productos hasta que el admin lo activa.

## Puesta en marcha

1. Crear Supabase y Cloudflare con un correo de la tienda.
2. Ejecutar `database.sql` en el SQL Editor.
3. Desactivar el registro público en Supabase Auth.
4. Crear el primer usuario y volverlo admin (instrucciones al final del SQL).
5. Crear el bucket de R2 y publicar.
6. En Cloudflare, agregar el secreto `SUPABASE_SECRETA` con una clave `sb_secret_...` de Supabase.

Empleados nuevos: crean su cuenta desde la entrada y se activan en Administración.

La clave secreta solo existe en Cloudflare. Nunca va en el código, en GitHub ni en el navegador.

## Por confirmar con la tienda

- Número de cajas (la base admite varias, con un turno abierto por caja).
- Si se permite vender sin existencia (hoy no).
- Si los empleados pueden ver costos y hacer devoluciones (hoy sí).
- Impresora de tickets, impresora de etiquetas y facturación.
