-- Solo para una base creada antes de poder modificar pedidos y agregar a tickets pagados. No cambia ningún pedido guardado.
ALTER TABLE orders ADD COLUMN parent INTEGER;
ALTER TABLE orders ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN news TEXT NOT NULL DEFAULT '{}';
CREATE INDEX IF NOT EXISTS orders_parent ON orders (parent);
