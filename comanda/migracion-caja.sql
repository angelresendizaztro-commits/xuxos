-- Solo para una base creada antes del corte de caja.
ALTER TABLE orders ADD COLUMN pay TEXT;
CREATE TABLE IF NOT EXISTS costs (product TEXT PRIMARY KEY, cost REAL NOT NULL);
CREATE TABLE IF NOT EXISTS cash (day TEXT PRIMARY KEY, opening REAL NOT NULL, spent REAL NOT NULL, counted REAL NOT NULL, note TEXT NOT NULL DEFAULT '', closed_at INTEGER NOT NULL, closed_by INTEGER NOT NULL);
