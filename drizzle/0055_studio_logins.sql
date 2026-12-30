CREATE TABLE studio_logins (
  email TEXT PRIMARY KEY COLLATE NOCASE,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  salt TEXT NOT NULL,
  digest TEXT NOT NULL,
  generation TEXT NOT NULL,
  updated INTEGER NOT NULL
);
CREATE TABLE studio_sessions (
  token TEXT PRIMARY KEY,
  email TEXT NOT NULL COLLATE NOCASE,
  generation TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX studio_sessions_email ON studio_sessions(email);
CREATE INDEX studio_sessions_expiry ON studio_sessions(expires);
CREATE TABLE studio_password_links (
  token TEXT PRIMARY KEY,
  email TEXT NOT NULL COLLATE NOCASE,
  expires INTEGER NOT NULL
);
CREATE INDEX studio_links_email ON studio_password_links(email);
CREATE TABLE studio_login_limits (
  bucket TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL,
  expires INTEGER NOT NULL
);

-- Redeem links and invalidate existing sessions in the same transaction.
CREATE TRIGGER studio_login_created AFTER INSERT ON studio_logins BEGIN
  DELETE FROM studio_password_links WHERE email=NEW.email;
END;
CREATE TRIGGER studio_login_changed AFTER UPDATE ON studio_logins BEGIN
  DELETE FROM studio_password_links WHERE email=NEW.email;
  DELETE FROM studio_sessions WHERE email=NEW.email;
END;
CREATE TRIGGER studio_access_changed AFTER UPDATE OF enabled,role ON studio_team
WHEN NEW.enabled<>OLD.enabled OR NEW.role<>OLD.role BEGIN
  DELETE FROM studio_sessions WHERE email=NEW.email;
  DELETE FROM studio_password_links WHERE email=NEW.email;
  UPDATE studio_logins SET generation=lower(hex(randomblob(16))) WHERE email=NEW.email;
END;
