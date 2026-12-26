# Comanda viva

Pedidos, parrilla y ventas de XUXO'S. Es un sistema aparte de la página pública: corre en Cloudflare Workers con una base D1, y la página solo lleva un enlace.

- `public/`: pantallas. `core.js` tiene el menú, los precios y las cuentas; lo usa también el servidor.
- `src/worker.js`: inicio de sesión, permisos y datos.
- Ingredientes que se quitan con un toque: `WITHOUT` en `public/core.js`. Falta que XUXO'S confirme la lista.
- `public/excel.js` arma el reporte en Excel y `public/xlsx.js` escribe el archivo, sin librerías externas.
- `muestra/api.js`: reemplaza a `public/api.js` para enseñar la comanda con ventas de ejemplo.

**Si cambia un precio, hay que cambiarlo en `public/core.js` y en `../js/pagina.js`.**

## Excel

Dueño > Excel. Se elige de qué fecha a qué fecha, hasta 366 días, y se descarga. Lleva resumen, ventas por día, días y horas, productos, caja, promociones, una hoja para restar gastos, pedidos y detalle. Solo el dueño puede bajarlo.

## Horario

Dueño > Horario. Cambia la hora de abrir y cerrar de cada día y agrega excepciones: no abrimos, otro horario, o solo un mensaje. La página lo lee de `/api/horario`, que es público y solo entrega horario y avisos. Sin conexión, la página muestra el horario escrito en su código.

- Un cierre avisa en la página desde 7 días antes. Un mensaje solo sale en sus fechas.
- Un día cerrado no cuenta para la meta. Un día de descanso que se abre por excepción tampoco la sube.
- Un horario nuevo cuenta desde el día en que se guarda; las metas anteriores no cambian.
- Se guarda en `settings` (`hours` y `special`); no hay que migrar la base. No admite cerrar después de medianoche.

## Cuentas

- Debe haber en caja = con lo que se abrió + ventas en efectivo - lo que salió de la caja.
- Ganancia = venta - costo de preparar. Usa el costo capturado hoy, también para fechas pasadas, y no resta renta, sueldos ni gastos.
- Una base anterior al corte de caja se actualiza con `migracion-caja.sql`.

## Datos de ejemplo

`demo.sql` activa 12 semanas de ventas inventadas para demostrar la comanda (`src/demo.js`). Se completan solas hasta la hora actual y la pantalla avisa que son de ejemplo. El dueño las borra en Ajustes, "Borrar datos de ejemplo", y la comanda queda en cero.

## Accesos

| Tipo | Ve |
|---|---|
| Equipo | Tomar pedido y Parrilla |
| Dueño | Todo: ventas, corte de caja, promociones, horario y ajustes (meta, costos y usuarios) |

El servidor revisa el permiso en cada solicitud. La sesión dura 12 horas.

## Publicación

Está en https://xuxos-comanda.bot-capacitacion-tecnica.workers.dev, con la base D1 `xuxos-comanda`. Integrar cambios en GitHub no la actualiza; se publica con `npx wrangler deploy`.

La cuenta del dueño se crea una sola vez en `/#instalar` con el código `SETUP_CODE`. Después se borra con `npx wrangler secret delete SETUP_CODE`.

Falta antes de usarla con ventas reales: respaldo programado de la base y plan en papel si se va el internet.

## Pruebas

    node --test test/core.test.mjs
    echo SETUP_CODE=codigo-de-prueba > .dev.vars
    npx wrangler d1 execute xuxos-comanda --local --file schema.sql
    npx wrangler dev        # en otra terminal: node test/api.test.mjs, con la base vacía
