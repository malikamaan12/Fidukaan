CREATE TABLE payment_settings (
  id INTEGER PRIMARY KEY NOT NULL CHECK(id=1),
  beneficiary TEXT NOT NULL, fawran TEXT NOT NULL, iban TEXT NOT NULL,
  tap_enabled INTEGER NOT NULL, fawran_enabled INTEGER NOT NULL,
  iban_enabled INTEGER NOT NULL, qr_enabled INTEGER NOT NULL,
  qr_key TEXT, qr_type TEXT, qr_image BLOB,
  revision INTEGER NOT NULL, updated_at INTEGER NOT NULL, updated_by TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE payment_settings_history (
  revision INTEGER PRIMARY KEY NOT NULL, changed_fields TEXT NOT NULL,
  changed_at INTEGER NOT NULL, changed_by TEXT NOT NULL
);
