-- Novedades EVA: base de datos completa (único archivo SQL del proyecto)
-- Pegar completo en Supabase > SQL Editor y ejecutar UNA vez en un proyecto nuevo.

begin;

create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;

-- Funciones internas: fuera de "public" para que no queden expuestas en la API.
create schema if not exists privado;

-- ============ TABLAS ============

create table public.perfiles (
  id        uuid primary key references auth.users (id) on delete cascade,
  nombre    text not null default '',
  rol       text not null default 'empleado' check (rol in ('admin', 'empleado')),
  activo    boolean not null default false,
  creado_en timestamptz not null default now()
);

create table public.categorias (
  id     bigint generated always as identity primary key,
  nombre text not null check (btrim(nombre) <> ''),
  activa boolean not null default true
);
create unique index categorias_nombre_unico on public.categorias (lower(btrim(nombre)));

-- Empieza en 10000001: siempre 8 dígitos y sin ceros a la izquierda (Excel se los come).
create sequence public.productos_codigo_seq
  start 10000001 minvalue 10000001 maxvalue 99999999 no cycle;

-- Una fila = una cosa que se etiqueta. "Rojo" y "Azul" son dos filas.
create table public.productos (
  id               uuid primary key default gen_random_uuid(),
  codigo           text not null unique
                   default nextval('public.productos_codigo_seq')::text
                   check (codigo ~ '^[0-9]{8}$'),
  nombre           text not null check (btrim(nombre) <> '' and length(nombre) <= 120),
  variante         text not null default '' check (length(variante) <= 60),
  descripcion      text not null default '',
  precio           numeric(10,2) not null check (precio >= 0),
  -- Costo promedio. Solo lo cambian las compras (registrar_movimiento).
  costo            numeric(12,4) not null default 0 check (costo >= 0),
  existencia       integer not null default 0,
  existencia_minima integer not null default 3 check (existencia_minima >= 0),
  -- Para productos que ya traen código de barras de fábrica.
  codigo_fabricante text unique check (codigo_fabricante ~ '^[0-9A-Za-z-]{4,32}$'),
  categoria_id     bigint references public.categorias (id),
  foto_key         text,
  activo           boolean not null default true,
  -- version_etiqueta sube cuando cambia algo impreso; version_impresa es la última en papel.
  version_etiqueta integer not null default 1,
  version_impresa  integer not null default 0,
  etiqueta_pendiente boolean generated always as (version_impresa < version_etiqueta) stored,
  creado_por       uuid default auth.uid() references public.perfiles (id) on delete set null,
  creado_en        timestamptz not null default now(),
  actualizado_en   timestamptz not null default now()
);
alter sequence public.productos_codigo_seq owned by public.productos.codigo;

create index productos_nombre_trgm on public.productos using gin (nombre extensions.gin_trgm_ops);
create index productos_recientes   on public.productos (creado_en desc);
create index productos_categoria   on public.productos (categoria_id);
create index productos_pendientes  on public.productos (creado_en) where etiqueta_pendiente and activo;

-- Historial: quién imprimió, qué y cuántas.
create table public.impresiones (
  id          bigint generated always as identity primary key,
  producto_id uuid not null references public.productos (id),
  cantidad    integer not null check (cantidad between 1 and 1000),
  usuario_id  uuid references public.perfiles (id) on delete set null,
  creado_en   timestamptz not null default now()
);
create index impresiones_producto on public.impresiones (producto_id);

-- Turno de caja: se abre con un fondo y se cierra contando el efectivo.
create table public.turnos (
  id          uuid primary key default gen_random_uuid(),
  caja        smallint not null check (caja > 0),
  usuario_id  uuid not null references public.perfiles (id),
  fondo       numeric(12,2) not null check (fondo >= 0),
  abierto_en  timestamptz not null default now(),
  cerrado_en  timestamptz,
  esperado    numeric(12,2),
  contado     numeric(12,2) check (contado >= 0),
  check ((cerrado_en is null) = (contado is null) and (cerrado_en is null) = (esperado is null))
);
create unique index un_turno_abierto_por_caja on public.turnos (caja) where cerrado_en is null;

-- Dinero que entra o sale del cajón sin ser venta. Negativo = retiro.
create table public.efectivo_movimientos (
  id         uuid primary key,
  turno_id   uuid not null references public.turnos (id),
  monto      numeric(12,2) not null check (monto <> 0),
  motivo     text not null check (btrim(motivo) <> ''),
  usuario_id uuid not null references public.perfiles (id),
  creado_en  timestamptz not null default now()
);
create index efectivo_turno on public.efectivo_movimientos (turno_id);

create table public.ventas (
  id         uuid primary key,
  folio      bigint generated always as identity unique,
  turno_id   uuid not null references public.turnos (id),
  usuario_id uuid not null references public.perfiles (id),
  forma_pago text not null check (forma_pago in ('efectivo', 'tarjeta', 'transferencia')),
  total      numeric(12,2) not null check (total >= 0),
  recibido   numeric(12,2),
  creado_en  timestamptz not null default now()
);
create index ventas_fecha on public.ventas (creado_en);
create index ventas_turno on public.ventas (turno_id);

-- Guarda precio y costo del momento: cambiar un precio no altera reportes viejos.
create table public.venta_detalle (
  venta_id    uuid not null references public.ventas (id),
  producto_id uuid not null references public.productos (id),
  cantidad    integer not null check (cantidad > 0),
  devuelto    integer not null default 0,
  precio      numeric(10,2) not null,
  costo       numeric(12,4) not null,
  primary key (venta_id, producto_id),
  check (devuelto between 0 and cantidad)
);
create index detalle_producto on public.venta_detalle (producto_id);

create table public.devoluciones (
  id         uuid primary key,
  venta_id   uuid not null references public.ventas (id),
  turno_id   uuid not null references public.turnos (id),
  usuario_id uuid not null references public.perfiles (id),
  total      numeric(12,2) not null,
  costo      numeric(14,4) not null,
  creado_en  timestamptz not null default now()
);
create index devoluciones_fecha on public.devoluciones (creado_en);
create index devoluciones_turno on public.devoluciones (turno_id);

-- Historial de inventario. Nunca se edita ni se borra.
create table public.movimientos (
  id               bigint generated always as identity primary key,
  operacion_id     uuid not null,
  producto_id      uuid not null references public.productos (id),
  tipo             text not null check (tipo in ('inicial', 'compra', 'venta', 'devolucion', 'merma', 'ajuste')),
  cantidad         integer not null check (cantidad <> 0),
  costo            numeric(12,4) not null,
  existencia_final integer not null,
  proveedor        text not null default '',
  nota             text not null default '',
  usuario_id       uuid not null references public.perfiles (id),
  creado_en        timestamptz not null default now(),
  unique (operacion_id, producto_id)
);
create index movimientos_producto on public.movimientos (producto_id, id desc);
create index movimientos_fecha on public.movimientos (creado_en);

-- ============ PERMISOS: FUNCIONES DE APOYO ============

create function privado.es_activo() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.perfiles where id = auth.uid() and activo);
$$;

create function privado.es_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.perfiles where id = auth.uid() and activo and rol = 'admin');
$$;

-- ============ TRIGGERS ============

-- Cada usuario nuevo nace INACTIVO: no ve nada hasta que un admin lo active.
create function privado.crear_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfiles (id, nombre)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'nombre', new.email, ''));
  return new;
end;
$$;

create trigger al_crear_usuario after insert on auth.users
  for each row execute function privado.crear_perfil();

-- Un código no puede ser a la vez interno de un producto y de fábrica de otro.
create function privado.revisar_codigos() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(724001);
  if tg_op = 'INSERT' then
    while exists (select 1 from public.productos where codigo_fabricante = new.codigo)
          or new.codigo = new.codigo_fabricante loop
      new.codigo := nextval('public.productos_codigo_seq')::text;
    end loop;
  end if;
  if new.codigo_fabricante is not null
     and exists (select 1 from public.productos where codigo = new.codigo_fabricante) then
    raise exception 'Ese código ya lo usa otro producto' using errcode = '23505';
  end if;
  return new;
end;
$$;

create trigger producto_codigos before insert or update of codigo_fabricante on public.productos
  for each row execute function privado.revisar_codigos();

create function privado.antes_de_actualizar_producto() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.codigo is distinct from old.codigo then
    raise exception 'El código de un producto no se puede cambiar';
  end if;
  if new.activo is distinct from old.activo
     and auth.uid() is not null and not privado.es_admin() then
    raise exception 'Solo un admin puede dar de baja o reactivar productos';
  end if;
  if (new.nombre, new.variante, new.precio)
     is distinct from (old.nombre, old.variante, old.precio) then
    new.version_etiqueta := old.version_etiqueta + 1;
  end if;
  new.actualizado_en := now();
  return new;
end;
$$;

create trigger producto_actualizado before update on public.productos
  for each row execute function privado.antes_de_actualizar_producto();

-- ============ CONFIRMAR IMPRESIÓN ============
-- Se llama cuando el usuario confirma que las etiquetas SÍ salieron.
-- p_items: [{"id": "<uuid>", "version": 1, "cantidad": 12}, ...]
-- Manda la versión impresa: si alguien cambió el precio mientras tanto, sigue pendiente.

create function public.registrar_impresion(p_items jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_item  record;
  v_total integer := 0;
begin
  if not privado.es_activo() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  for v_item in
    select * from jsonb_to_recordset(p_items) as x(id uuid, version integer, cantidad integer)
    order by id
  loop
    update public.productos
       set version_impresa = greatest(version_impresa, v_item.version)
     where id = v_item.id and v_item.version between 1 and version_etiqueta;
    if not found then
      raise exception 'Producto o versión inválida: %', v_item.id;
    end if;

    insert into public.impresiones (producto_id, cantidad, usuario_id)
    values (v_item.id, v_item.cantidad, auth.uid());
    v_total := v_total + v_item.cantidad;
  end loop;

  return v_total;
end;
$$;

-- ============ CAJA, VENTAS E INVENTARIO ============
-- El navegador nunca escribe existencias ni dinero: solo llama a estas funciones.
-- Ventas, devoluciones, movimientos y retiros reciben un id de la app: repetirlos no duplica nada.

-- Turno abierto que el usuario actual puede operar. Lo bloquea contra un cierre simultáneo.
create function privado.exigir_turno(p_turno uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not privado.es_activo() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  perform 1 from public.turnos
   where id = p_turno and cerrado_en is null
     and (usuario_id = auth.uid() or privado.es_admin())
   for share;
  if not found then raise exception 'El turno no está abierto o no es tuyo'; end if;
end;
$$;

create function public.abrir_turno(p_caja integer, p_fondo numeric) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not privado.es_activo() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  insert into public.turnos (caja, usuario_id, fondo)
  values (p_caja, auth.uid(), p_fondo) returning id into v_id;
  return v_id;
exception when unique_violation then
  raise exception 'La caja % ya tiene un turno abierto', p_caja;
end;
$$;

create function public.registrar_efectivo(p_id uuid, p_turno uuid, p_monto numeric, p_motivo text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_turno(p_turno);
  insert into public.efectivo_movimientos (id, turno_id, monto, motivo, usuario_id)
  values (p_id, p_turno, p_monto, p_motivo, auth.uid())
  on conflict (id) do nothing;
end;
$$;

create function public.cerrar_turno(p_turno uuid, p_contado numeric)
returns table (esperado numeric, contado numeric, diferencia numeric)
language plpgsql security definer set search_path = '' as $$
declare v_esperado numeric;
begin
  if p_contado is null or p_contado < 0 then raise exception 'Falta el efectivo contado'; end if;
  perform 1 from public.turnos t
   where t.id = p_turno and t.cerrado_en is null and privado.es_activo()
     and (t.usuario_id = auth.uid() or privado.es_admin())
   for update;
  if not found then raise exception 'El turno no está abierto o no es tuyo'; end if;

  select t.fondo
       + coalesce((select sum(v.total) from public.ventas v
                    where v.turno_id = t.id and v.forma_pago = 'efectivo'), 0)
       - coalesce((select sum(d.total) from public.devoluciones d
                     join public.ventas v on v.id = d.venta_id
                    where d.turno_id = t.id and v.forma_pago = 'efectivo'), 0)
       + coalesce((select sum(e.monto) from public.efectivo_movimientos e
                    where e.turno_id = t.id), 0)
    into v_esperado from public.turnos t where t.id = p_turno;

  update public.turnos t set cerrado_en = now(), esperado = v_esperado, contado = p_contado
   where t.id = p_turno;
  return query select v_esperado, p_contado, p_contado - v_esperado;
end;
$$;

-- p_items: [{"id": "<producto>", "cantidad": 2}, ...]
-- p_total es lo que vio el cajero. Si un precio cambió, la venta se detiene.
create function public.registrar_venta(
  p_id uuid, p_turno uuid, p_forma_pago text, p_total numeric, p_recibido numeric, p_items jsonb
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_folio bigint;
  v_total numeric := 0;
  v_item  record;
  v_prod  public.productos;
begin
  perform privado.exigir_turno(p_turno);
  insert into public.ventas (id, turno_id, usuario_id, forma_pago, total, recibido)
  values (p_id, p_turno, auth.uid(), p_forma_pago, p_total,
          case when p_forma_pago = 'efectivo' then p_recibido end)
  on conflict (id) do nothing returning folio into v_folio;
  if v_folio is null then
    select folio into v_folio from public.ventas where id = p_id and usuario_id = auth.uid();
    if v_folio is null then raise exception 'Identificador de venta inválido'; end if;
    return v_folio;
  end if;

  for v_item in
    select x.id, sum(x.cantidad)::integer as cantidad, min(x.cantidad) as menor, count(x.cantidad) = count(*) as completo
      from jsonb_to_recordset(p_items) as x(id uuid, cantidad integer) group by x.id order by x.id
  loop
    if not v_item.completo or v_item.menor < 1 then raise exception 'Cantidad inválida'; end if;
    select * into v_prod from public.productos where id = v_item.id and activo for update;
    if not found then raise exception 'Producto no disponible'; end if;
    if v_prod.existencia < v_item.cantidad then
      raise exception 'Solo hay % de %', v_prod.existencia, v_prod.nombre;
    end if;
    update public.productos set existencia = existencia - v_item.cantidad where id = v_prod.id;
    insert into public.venta_detalle (venta_id, producto_id, cantidad, precio, costo)
    values (p_id, v_prod.id, v_item.cantidad, v_prod.precio, v_prod.costo);
    insert into public.movimientos
      (operacion_id, producto_id, tipo, cantidad, costo, existencia_final, usuario_id)
    values (p_id, v_prod.id, 'venta', -v_item.cantidad, v_prod.costo,
            v_prod.existencia - v_item.cantidad, auth.uid());
    v_total := v_total + v_prod.precio * v_item.cantidad;
  end loop;

  if not exists (select 1 from public.venta_detalle where venta_id = p_id) then
    raise exception 'La venta no tiene productos';
  end if;
  if p_total is distinct from v_total then
    raise exception 'El total cambió a %. Revisa la venta.', v_total;
  end if;
  if p_forma_pago = 'efectivo' and coalesce(p_recibido, 0) < v_total then
    raise exception 'El efectivo recibido no alcanza';
  end if;
  return v_folio;
end;
$$;

-- Devuelve piezas al inventario y dinero por la misma forma de pago.
-- Si la pieza viene dañada, después se registra una merma.
create function public.registrar_devolucion(p_id uuid, p_venta uuid, p_turno uuid, p_items jsonb)
returns numeric
language plpgsql security definer set search_path = '' as $$
declare
  v_total  numeric := 0;
  v_costo  numeric := 0;
  v_previa numeric;
  v_item   record;
  v_det    public.venta_detalle;
  v_final  integer;
begin
  perform privado.exigir_turno(p_turno);
  perform 1 from public.ventas where id = p_venta for update;
  if not found then raise exception 'La venta no existe'; end if;
  select total into v_previa from public.devoluciones where id = p_id and venta_id = p_venta;
  if found then return v_previa; end if;

  for v_item in
    select x.id, sum(x.cantidad)::integer as cantidad, min(x.cantidad) as menor, count(x.cantidad) = count(*) as completo
      from jsonb_to_recordset(p_items) as x(id uuid, cantidad integer) group by x.id order by x.id
  loop
    if not v_item.completo or v_item.menor < 1 then raise exception 'Cantidad inválida'; end if;
    select * into v_det from public.venta_detalle where venta_id = p_venta and producto_id = v_item.id;
    if not found or v_det.devuelto + v_item.cantidad > v_det.cantidad then
      raise exception 'Se quiere devolver más de lo vendido';
    end if;
    update public.venta_detalle set devuelto = devuelto + v_item.cantidad
     where venta_id = p_venta and producto_id = v_item.id;
    update public.productos set existencia = existencia + v_item.cantidad
     where id = v_item.id returning existencia into v_final;
    insert into public.movimientos
      (operacion_id, producto_id, tipo, cantidad, costo, existencia_final, usuario_id)
    values (p_id, v_item.id, 'devolucion', v_item.cantidad, v_det.costo, v_final, auth.uid());
    v_total := v_total + v_det.precio * v_item.cantidad;
    v_costo := v_costo + v_det.costo * v_item.cantidad;
  end loop;
  if v_costo = 0 and v_total = 0 and not exists (select 1 from public.movimientos where operacion_id = p_id) then
    raise exception 'La devolución no tiene productos';
  end if;

  insert into public.devoluciones (id, venta_id, turno_id, usuario_id, total, costo)
  values (p_id, p_venta, p_turno, auth.uid(), v_total, v_costo);
  return v_total;
end;
$$;

-- p_items: [{"id": "<producto>", "cantidad": 24, "costo": 18}, ...]
-- inicial, compra y merma llevan cantidad positiva. ajuste lleva la diferencia (+ o -).
create function public.registrar_movimiento(
  p_operacion uuid, p_tipo text, p_items jsonb, p_proveedor text default '', p_nota text default ''
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_item  record;
  v_prod  public.productos;
  v_delta integer;
  v_costo numeric;
  v_n     integer := 0;
begin
  if p_tipo is null or p_tipo not in ('inicial', 'compra', 'merma', 'ajuste') then
    raise exception 'Tipo de movimiento inválido';
  end if;
  if not privado.es_activo() or (p_tipo in ('merma', 'ajuste') and not privado.es_admin()) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_operacion::text, 0));
  if exists (select 1 from public.movimientos where operacion_id = p_operacion) then return 0; end if;

  for v_item in
    select * from jsonb_to_recordset(p_items) as x(id uuid, cantidad integer, costo numeric) order by id
  loop
    if v_item.cantidad is null or v_item.cantidad = 0 or (p_tipo <> 'ajuste' and v_item.cantidad < 0) then
      raise exception 'Cantidad inválida';
    end if;
    select * into v_prod from public.productos where id = v_item.id and activo for update;
    if not found then raise exception 'Producto no disponible'; end if;
    v_delta := case when p_tipo = 'merma' then -v_item.cantidad else v_item.cantidad end;
    if v_prod.existencia + v_delta < 0 then
      raise exception 'Solo hay % de %', v_prod.existencia, v_prod.nombre;
    end if;
    v_costo := v_prod.costo;
    if p_tipo in ('inicial', 'compra') then
      if v_item.costo is null or v_item.costo < 0 then raise exception 'Falta el costo'; end if;
      v_costo := round((greatest(v_prod.existencia, 0) * v_prod.costo + v_delta * v_item.costo)
                       / (greatest(v_prod.existencia, 0) + v_delta), 4);
    end if;
    update public.productos set existencia = existencia + v_delta, costo = v_costo where id = v_prod.id;
    insert into public.movimientos
      (operacion_id, producto_id, tipo, cantidad, costo, existencia_final, proveedor, nota, usuario_id)
    values (p_operacion, v_prod.id, p_tipo, v_delta,
            case when p_tipo in ('inicial', 'compra') then v_item.costo else v_prod.costo end,
            v_prod.existencia + v_delta, coalesce(p_proveedor, ''), coalesce(p_nota, ''), auth.uid());
    v_n := v_n + 1;
  end loop;
  if v_n = 0 then raise exception 'El movimiento no tiene productos'; end if;
  return v_n;
end;
$$;

-- Ventas netas por día, hora de Mérida. Las devoluciones restan el día en que ocurren.
create function public.reporte_ventas(p_desde date, p_hasta date)
returns table (dia date, tickets bigint, ventas numeric, costo numeric, utilidad numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.es_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  return query
  with lim as (
    select p_desde::timestamp at time zone 'America/Merida' as a,
           (p_hasta + 1)::timestamp at time zone 'America/Merida' as b
  ), filas as (
    select v.creado_en as f, 1 as t, v.total as monto,
           (select sum(d.costo * d.cantidad) from public.venta_detalle d where d.venta_id = v.id) as c
      from public.ventas v, lim where v.creado_en >= lim.a and v.creado_en < lim.b
    union all
    select d.creado_en, 0, -d.total, -d.costo
      from public.devoluciones d, lim where d.creado_en >= lim.a and d.creado_en < lim.b
  )
  select g::date, coalesce(sum(x.t), 0)::bigint, coalesce(sum(x.monto), 0),
         round(coalesce(sum(x.c), 0), 2), round(coalesce(sum(x.monto - x.c), 0), 2)
    from generate_series(p_desde::timestamp, p_hasta::timestamp, interval '1 day') g
    left join filas x on (x.f at time zone 'America/Merida')::date = g::date
   group by g order by g;
end;
$$;

-- ============ SEGURIDAD (RLS + GRANTS) ============

alter table public.perfiles    enable row level security;
alter table public.categorias  enable row level security;
alter table public.productos   enable row level security;
alter table public.impresiones enable row level security;
alter table public.turnos enable row level security;
alter table public.efectivo_movimientos enable row level security;
alter table public.ventas enable row level security;
alter table public.venta_detalle enable row level security;
alter table public.devoluciones enable row level security;
alter table public.movimientos enable row level security;

-- Se quita todo y se devuelve solo lo necesario.
revoke all on public.perfiles, public.categorias, public.productos, public.impresiones
  from anon, authenticated;
revoke all on public.turnos, public.efectivo_movimientos, public.ventas, public.venta_detalle, public.devoluciones, public.movimientos
  from anon, authenticated;
revoke all on sequence public.productos_codigo_seq from anon, authenticated;
revoke all on function public.registrar_impresion(jsonb),
  public.abrir_turno(integer, numeric),
  public.registrar_efectivo(uuid, uuid, numeric, text),
  public.cerrar_turno(uuid, numeric),
  public.registrar_venta(uuid, uuid, text, numeric, numeric, jsonb),
  public.registrar_devolucion(uuid, uuid, uuid, jsonb),
  public.registrar_movimiento(uuid, text, jsonb, text, text),
  public.reporte_ventas(date, date)
  from public, anon;
revoke all on all functions in schema privado from public;

grant usage on schema privado to authenticated;
grant execute on function privado.es_activo(), privado.es_admin() to authenticated;
grant execute on function public.registrar_impresion(jsonb),
  public.abrir_turno(integer, numeric),
  public.registrar_efectivo(uuid, uuid, numeric, text),
  public.cerrar_turno(uuid, numeric),
  public.registrar_venta(uuid, uuid, text, numeric, numeric, jsonb),
  public.registrar_devolucion(uuid, uuid, uuid, jsonb),
  public.registrar_movimiento(uuid, text, jsonb, text, text),
  public.reporte_ventas(date, date)
  to authenticated;
grant usage on sequence public.productos_codigo_seq to authenticated;

grant select on public.perfiles, public.categorias, public.productos, public.impresiones
  to authenticated;
grant select on public.turnos, public.efectivo_movimientos, public.ventas, public.venta_detalle, public.devoluciones, public.movimientos
  to authenticated;
grant update (nombre, rol, activo) on public.perfiles to authenticated;
grant insert (nombre), update (nombre, activa) on public.categorias to authenticated;
-- Ni codigo, ni existencia, ni costo, ni versiones, ni creado_por: esos no los toca el navegador.
grant insert (id, nombre, variante, descripcion, precio, categoria_id, foto_key, existencia_minima, codigo_fabricante)
  on public.productos to authenticated;
grant update (nombre, variante, descripcion, precio, categoria_id, foto_key, existencia_minima, codigo_fabricante, activo)
  on public.productos to authenticated;

create policy perfiles_ver on public.perfiles for select to authenticated
  using (id = (select auth.uid()) or (select privado.es_admin()));
create policy perfiles_editar on public.perfiles for update to authenticated
  using ((select privado.es_admin())) with check ((select privado.es_admin()));

create policy categorias_ver on public.categorias for select to authenticated
  using ((select privado.es_activo()));
create policy categorias_crear on public.categorias for insert to authenticated
  with check ((select privado.es_admin()));
create policy categorias_editar on public.categorias for update to authenticated
  using ((select privado.es_admin())) with check ((select privado.es_admin()));

create policy productos_ver on public.productos for select to authenticated
  using ((select privado.es_activo()));
create policy productos_crear on public.productos for insert to authenticated
  with check ((select privado.es_activo()));
create policy productos_editar on public.productos for update to authenticated
  using ((select privado.es_activo())) with check ((select privado.es_activo()));
-- Sin política de DELETE a propósito: los productos se dan de baja, no se borran.

create policy impresiones_ver on public.impresiones for select to authenticated
  using ((select privado.es_activo()));

create policy turnos_ver on public.turnos for select to authenticated
  using ((select privado.es_admin()) or (usuario_id = (select auth.uid()) and (select privado.es_activo())));
create policy efectivo_ver on public.efectivo_movimientos for select to authenticated
  using ((select privado.es_admin()) or (usuario_id = (select auth.uid()) and (select privado.es_activo())));
create policy ventas_ver on public.ventas for select to authenticated
  using ((select privado.es_activo()));
create policy detalle_ver on public.venta_detalle for select to authenticated
  using ((select privado.es_activo()));
create policy devoluciones_ver on public.devoluciones for select to authenticated
  using ((select privado.es_activo()));
create policy movimientos_ver on public.movimientos for select to authenticated
  using ((select privado.es_activo()));

commit;

-- ============ ACTUALIZACIÓN 1 (25 dic 2026) ============
-- Se puede ejecutar aparte sobre una base ya creada, y repetir sin daño.
begin;

alter table public.productos
  add column if not exists existencia_baja boolean
    generated always as (existencia <= existencia_minima) stored,
  -- Texto sin acentos ni mayúsculas: "ceramica" encuentra "Cerámica".
  add column if not exists busqueda text
    generated always as (translate(lower(nombre || ' ' || variante), 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunaeiouun')) stored;

drop index if exists public.productos_nombre_trgm;
create index if not exists productos_busqueda_trgm
  on public.productos using gin (busqueda extensions.gin_trgm_ops);

-- Cifras del turno en vivo, para el corte.
create or replace function public.resumen_turno(p_turno uuid)
returns table (fondo numeric, efectivo numeric, tarjeta numeric, transferencia numeric,
               movimientos numeric, esperado numeric, tickets bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.es_activo() or not exists (
    select 1 from public.turnos t
     where t.id = p_turno and (t.usuario_id = auth.uid() or privado.es_admin())
  ) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  return query
  with cobros as (
    select v.forma_pago as f, v.total as monto, 1 as t from public.ventas v where v.turno_id = p_turno
    union all
    select v.forma_pago, -d.total, 0 from public.devoluciones d
      join public.ventas v on v.id = d.venta_id where d.turno_id = p_turno
  ), sumas as (
    select coalesce(sum(c.monto) filter (where c.f = 'efectivo'), 0) as e,
           coalesce(sum(c.monto) filter (where c.f = 'tarjeta'), 0) as ta,
           coalesce(sum(c.monto) filter (where c.f = 'transferencia'), 0) as tr,
           coalesce(sum(c.t), 0)::bigint as n
      from cobros c
  ), caja as (
    select coalesce(sum(m.monto), 0) as m from public.efectivo_movimientos m where m.turno_id = p_turno
  )
  select t.fondo, s.e, s.ta, s.tr, c.m, t.fondo + s.e + c.m, s.n
    from public.turnos t, sumas s, caja c where t.id = p_turno;
end;
$$;

-- Productos con más ventas netas del periodo.
create or replace function public.reporte_productos(p_desde date, p_hasta date, p_limite integer default 10)
returns table (id uuid, codigo text, nombre text, variante text, piezas bigint, ventas numeric, utilidad numeric)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_a timestamptz := p_desde::timestamp at time zone 'America/Merida';
  v_b timestamptz := (p_hasta + 1)::timestamp at time zone 'America/Merida';
begin
  if not privado.es_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  return query
  with filas as (
    select d.producto_id as pid, d.cantidad as n, d.precio as p, d.costo as c
      from public.venta_detalle d join public.ventas v on v.id = d.venta_id
     where v.creado_en >= v_a and v.creado_en < v_b
    union all
    select m.producto_id, -m.cantidad, d.precio, d.costo
      from public.devoluciones r
      join public.movimientos m on m.operacion_id = r.id and m.tipo = 'devolucion'
      join public.venta_detalle d on d.venta_id = r.venta_id and d.producto_id = m.producto_id
     where r.creado_en >= v_a and r.creado_en < v_b
  )
  select p.id, p.codigo, p.nombre, p.variante, sum(f.n)::bigint, sum(f.n * f.p),
         round(sum(f.n * (f.p - f.c)), 2)
    from filas f join public.productos p on p.id = f.pid
   group by p.id having sum(f.n) <> 0
   order by 6 desc, p.nombre limit least(greatest(p_limite, 1), 100);
end;
$$;

revoke all on function public.resumen_turno(uuid),
  public.reporte_productos(date, date, integer) from public, anon;
grant execute on function public.resumen_turno(uuid),
  public.reporte_productos(date, date, integer) to authenticated;

notify pgrst, 'reload schema';

commit;
-- ============ FIN ACTUALIZACIÓN 1 ============

-- ============ ACTUALIZACIÓN 2 (25 dic 2026) ============
-- Datos por categoría (color, talla, aroma...). Se puede repetir sin daño.
begin;

-- Qué datos suele llevar cada categoría. Son sugerencias, nunca obligatorios.
alter table public.categorias
  add column if not exists campos text[] not null default '{}'
    check (cardinality(campos) <= 8);

-- [{"nombre": "Color", "valor": "Negro"}, ...]. "variante" guarda los valores juntos: "Negro, M".
alter table public.productos
  add column if not exists detalles jsonb not null default '[]'
    check (jsonb_typeof(detalles) = 'array' and pg_column_size(detalles) < 4000);

alter table public.productos drop constraint if exists productos_variante_check;
alter table public.productos add constraint productos_variante_check check (length(variante) <= 120);

grant insert (campos), update (campos) on public.categorias to authenticated;
grant insert (detalles), update (detalles) on public.productos to authenticated;

notify pgrst, 'reload schema';

commit;
-- ============ FIN ACTUALIZACIÓN 2 ============

-- ============ ACTUALIZACIÓN 3 (25 dic 2026) ============
-- Avisos de ganancia y productos por revisar. Se puede repetir sin daño.
begin;

-- Una sola fila con los límites de los avisos.
create table if not exists public.ajustes (
  id            boolean primary key default true check (id),
  margen_minimo integer not null default 15 check (margen_minimo between 0 and 90),
  dias_sin_venta integer not null default 60 check (dias_sin_venta between 7 and 365)
);
insert into public.ajustes default values on conflict do nothing;

alter table public.ajustes enable row level security;
revoke all on public.ajustes from anon, authenticated;
grant select, update (margen_minimo, dias_sin_venta) on public.ajustes to authenticated;
drop policy if exists ajustes_ver on public.ajustes;
create policy ajustes_ver on public.ajustes for select to authenticated
  using ((select privado.es_activo()));
drop policy if exists ajustes_editar on public.ajustes;
create policy ajustes_editar on public.ajustes for update to authenticated
  using ((select privado.es_admin())) with check ((select privado.es_admin()));

-- Hasta 20 productos por tipo de problema; "total" dice cuántos hay en realidad.
create or replace function public.productos_por_revisar()
returns table (tipo text, total bigint, id uuid, codigo text, nombre text, variante text,
               precio numeric, costo numeric, existencia integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.es_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  return query
  with a as (select * from public.ajustes), marcados as (
    select case
             when p.costo = 0 and (p.existencia > 0
                  or exists (select 1 from public.venta_detalle d where d.producto_id = p.id)) then 'sin_costo'
             when p.costo > 0 and p.precio <= p.costo then 'perdida'
             when p.costo > 0 and (p.precio - p.costo) * 100 < a.margen_minimo * p.precio then 'margen'
           end as t, p.*
      from public.productos p, a where p.activo
    union all
    select 'parado', p.* from public.productos p, a
     where p.activo and p.existencia > 0
       and p.creado_en < now() - make_interval(days => a.dias_sin_venta)
       and not exists (
         select 1 from public.venta_detalle d join public.ventas v on v.id = d.venta_id
          where d.producto_id = p.id and v.creado_en >= now() - make_interval(days => a.dias_sin_venta))
  ), numerados as (
    select m.*, count(*) over (partition by m.t) as n,
           row_number() over (partition by m.t order by
             case when m.t = 'margen' then (m.precio - m.costo) / nullif(m.precio, 0) end,
             case when m.t = 'perdida' then m.precio - m.costo end,
             m.existencia * greatest(m.costo, m.precio) desc, m.codigo) as orden
      from marcados m where m.t is not null
  )
  select x.t, x.n, x.id, x.codigo, x.nombre, x.variante, x.precio, x.costo, x.existencia
    from numerados x where x.orden <= 20 order by x.t, x.orden;
end;
$$;
revoke all on function public.productos_por_revisar() from public, anon;
grant execute on function public.productos_por_revisar() to authenticated;

notify pgrst, 'reload schema';

commit;
-- ============ FIN ACTUALIZACIÓN 3 ============

-- ============ PRIMER ADMIN ============
-- 1) Crea el usuario en Authentication > Users.
-- 2) Cambia el correo y ejecuta esto aparte:
--
-- update public.perfiles set rol = 'admin', activo = true
-- where id = (select id from auth.users where email = 'correo@delatienda.com');
