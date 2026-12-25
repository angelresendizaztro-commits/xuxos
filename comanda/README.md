# Comanda viva

Pedidos, parrilla y ventas de XUXO'S. Es un sistema aparte de la página pública: corre en Cloudflare Workers con una base D1, y la página solo lleva un enlace.

- `public/`: pantallas. `core.js` tiene el menú, los precios y las cuentas; lo usa también el servidor.
- `src/worker.js`: inicio de sesión, permisos y datos.
- `muestra/api.js`: reemplaza a `public/api.js` para enseñar la comanda con ventas de ejemplo.

**Si cambia un precio, hay que cambiarlo en `public/core.js` y en `../js/pagina.js`.**

## Accesos

| Tipo | Ve |
|---|---|
| Equipo | Tomar pedido y Parrilla |
| Dueño | Todo: ventas, promociones y usuarios |

El servidor revisa el permiso en cada solicitud. La sesión dura 12 horas.

## Encenderla

    npx wrangler d1 create xuxos-comanda        # copiar el id a wrangler.jsonc
    npx wrangler d1 execute xuxos-comanda --remote --file schema.sql
    npx wrangler secret put SETUP_CODE          # código largo, de una sola vez
    npx wrangler deploy

Luego abrir `/#instalar`, crear la cuenta del dueño y borrar el secreto con `npx wrangler secret delete SETUP_CODE`.

Antes de usarla con ventas reales: medir el tiempo de CPU del inicio de sesión en el plan contratado y programar el respaldo de la base.

## Pruebas

    node --test test/core.test.mjs
    echo SETUP_CODE=codigo-de-prueba > .dev.vars
    npx wrangler d1 execute xuxos-comanda --local --file schema.sql
    npx wrangler dev        # en otra terminal: node test/api.test.mjs, con la base vacía
