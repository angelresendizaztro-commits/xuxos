-- Activa los datos de ejemplo: 12 semanas de ventas hasta hoy. Solo en una comanda sin ventas reales.
INSERT INTO settings (key, value) SELECT 'demo', '0' WHERE NOT EXISTS (SELECT 1 FROM orders) ON CONFLICT(key) DO NOTHING;
