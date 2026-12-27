-- Solo para una base creada antes de la pestaña Gastos.
CREATE TABLE IF NOT EXISTS budgets (week TEXT PRIMARY KEY, amount REAL);
CREATE TABLE IF NOT EXISTS spend (id INTEGER PRIMARY KEY, week TEXT NOT NULL, grp TEXT NOT NULL, name TEXT NOT NULL, unit TEXT NOT NULL CHECK (unit IN ('kg', 'pza', 'total')), qty REAL NOT NULL, price REAL NOT NULL, paid REAL, UNIQUE (week, grp, name));
