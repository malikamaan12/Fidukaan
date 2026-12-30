-- The shop owner remains in the deployment settings, outside the editable roles.
CREATE TABLE studio_team (
  email TEXT PRIMARY KEY COLLATE NOCASE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'orders', 'inventory')),
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  revision INTEGER NOT NULL DEFAULT 1,
  changed_at INTEGER NOT NULL,
  changed_by TEXT NOT NULL
);
