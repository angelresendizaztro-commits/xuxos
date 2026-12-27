# Comanda viva

Pedidos, parrilla y ventas de XUXO'S. Es un sistema aparte de la página pública: corre en Cloudflare Workers con una base D1, y la página solo lleva un enlace.

- `public/`: pantallas. `core.js` tiene el menú, los precios y las cuentas; lo usa también el servidor.
- `src/worker.js`: inicio de sesión, permisos y datos.
- Ingredientes que se quitan con un toque: `WITHOUT` en `public/core.js`. Falta que XUXO'S confirme la lista.
- `public/excel.js` arma el reporte en Excel y `public/xlsx.js` escribe el archivo, sin librerías externas.
- `muestra/api.js`: reemplaza a `public/api.js` para enseñar la comanda con ventas de ejemplo.

**Si cambia un precio, hay que cambiarlo en `public/core.js` y en `../js/pagina.js`.**

## Excel

Dueño > Excel. Se elige de qué fecha a qué fecha, hasta 366 días, y se descarga. Lleva resumen, ventas por día, días y horas, productos, mesas, mejoras de cada taco, caja, promociones, una hoja para restar gastos, pedidos y detalle. Solo el dueño puede bajarlo.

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
- Una base anterior a los agregados se actualiza con `migracion-agregados.sql`, antes de publicar el código.
- Una base anterior a la pestaña Gastos se actualiza con `migracion-gastos.sql`, antes de publicar el código.

## Cambiar pedidos y agregar a tickets pagados

- Un pedido sin cobrar se cambia en el mismo renglón de `orders` (`PUT /api/orders/:id`). `rev` cuenta sus cambios: si dos celulares lo cambian a la vez, solo entra uno y el otro ve la versión nueva. `news` le dice a la parrilla qué se agregó y qué ya no va. Lo que ya estaba conserva su precio.
- Un ticket cobrado nunca se modifica. Lo que se le agrega es otro pedido con `parent` = folio del ticket, que se cobra aparte. En pantalla se ven juntos: ya pagado y falta por pagar. Así no cambian la caja, las ventas ni el Excel de lo ya cobrado. En las cuentas, los dos son un solo pedido del día.
- Solo se agrega a tickets pagados el mismo día. Con un agregado, el cobro del ticket ya no se puede deshacer.

## Mesas

Son 10 y se eligen con botones (`TABLES` en `public/core.js`). Cada mesa tiene una sola cuenta abierta: si ya hay una sin cobrar, lo nuevo se suma a ella, aunque manden varios celulares a la vez, y la parrilla ve qué es nuevo. Al cobrarla o cancelarla, la mesa queda libre. Los pedidos para llevar y de WhatsApp siguen llevando nombre.

## Mejoras en los tacos

Al tocar un taco se abren sus mejoras (`UPS` en `public/core.js`, salen de `MENU.Mejoras`). El taco mejorado lleva "A quesadilla" al inicio de su nota y la mejora se guarda y se cobra en su renglón de siempre, "Mejora a quesadilla". `fold` los junta en pantalla y el servidor (`cover`) agrega la mejora si falta. Ventas, costos y Excel no cambian.

## Gastos de la semana

- `budgets` guarda el presupuesto de cada semana (lunes) y `spend` la lista: tipo, producto, cantidad, precio calculado y lo que de verdad se pagó (`paid`). Solo el dueño los ve. No cambian la caja, las ventas ni la ganancia.
- `public/gastos.js` tiene las cuentas y `public/gastos-pantalla.js` el dibujo. Los kilos sugeridos salen de lo vendido en las 4 semanas completas anteriores por los gramos crudos que escribe el dueño, redondeados al medio kilo de arriba. No cuentan hamburguesas ni el Jalapeño XuxoSpecial, porque falta que XUXO'S diga cuánta carne llevan.

## Datos de ejemplo

`demo.sql` activa 12 semanas de ventas inventadas para demostrar la comanda (`src/demo.js`). Se completan solas hasta la hora actual y la pantalla avisa que son de ejemplo. El dueño las borra en Ajustes, "Borrar datos de ejemplo", y la comanda queda en cero.

## Accesos

| Tipo | Ve |
|---|---|
| Equipo | Tomar pedido y Parrilla |
| Dueño | Todo: ventas, corte de caja, promociones, horario y ajustes (meta, costos y usuarios) |

El servidor revisa el permiso en cada solicitud. La sesión dura 12 horas.

## Respaldo

Cada lunes a las 4 AM se copia toda la base a un almacén privado de Cloudflare (KV `xuxos-comanda-respaldo`, `src/respaldo.js`), con dos intentos más a las 5 y 6 AM. Cada copia se guarda un año. No hay dirección pública para bajarla. Incluye usuarios con su contraseña cifrada, así que el archivo no se comparte. El dueño ve la fecha de la última copia en Ajustes y un aviso si pasan más de 8 días.

Para recuperar los datos, siempre en una base nueva, sin tocar la actual:

    npx wrangler kv key list --binding RESPALDO --remote
    npx wrangler kv key get respaldo-AAAA-MM-DD --binding RESPALDO --remote > respaldo.json
    node restaurar.mjs respaldo.json > restaurar.sql
    npx wrangler d1 create xuxos-comanda-restaurada
    npx wrangler d1 execute xuxos-comanda-restaurada --remote --file restaurar.sql

Después se cambia `database_name` y `database_id` en `wrangler.jsonc` y se publica. Todos vuelven a iniciar sesión. Se pierde lo capturado después de la copia; para un error de los últimos días, D1 Time Travel regresa la base a un minuto exacto.

La copia vive en la misma cuenta de Cloudflare: no protege si se pierde la cuenta.

El plan gratuito da 10 ms de proceso por tarea. La primera copia usó 7 ms. Cuando haya varios meses de ventas puede no alcanzar: revisar ese tiempo en los registros del Worker o pasar al plan de pago.

## Publicación

Está en https://xuxos-comanda.bot-capacitacion-tecnica.workers.dev, con la base D1 `xuxos-comanda`. Integrar cambios en GitHub no la actualiza; se publica con `npx wrangler deploy`.

La cuenta del dueño se crea una sola vez en `/#instalar` con el código `SETUP_CODE`. Después se borra con `npx wrangler secret delete SETUP_CODE`.

Falta antes de usarla con ventas reales: plan en papel si se va el internet.

## Pruebas

    node --test test/core.test.mjs
    echo SETUP_CODE=codigo-de-prueba > .dev.vars
    npx wrangler d1 execute xuxos-comanda --local --file schema.sql
    npx wrangler dev        # en otra terminal: node test/api.test.mjs, con la base vacía
    node test/respaldo.test.mjs   # recuperación; se explica en el archivo
