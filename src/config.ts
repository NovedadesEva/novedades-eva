// Datos públicos: la clave "publishable" está hecha para ir en el navegador.
// Los permisos los pone la base de datos. NUNCA pongas aquí la clave "secret" o "service_role".
export const SUPABASE_URL = 'https://lnygxwxkkouqoxjdatax.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_OK_hAqYW5YjSZ8620mFOOg_5S2Gbvp1';

export const TIENDA = 'Zapatería y Novedades Eva';
export const ZONA = 'America/Merida';

// Medidas en milímetros. Cámbialas según el rollo de la impresora.
// modulo = grosor de la barra más delgada: 0.375 mm son 3 puntos a 203 dpi.
export const ETIQUETA = { ancho: 50, alto: 25, modulo: 0.375 };
