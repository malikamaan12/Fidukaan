-- Partner logins never create or reference staff identities.
CREATE TABLE partner_logins (
  partner_id TEXT PRIMARY KEY REFERENCES partner_accounts(id) ON DELETE CASCADE,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  salt TEXT NOT NULL,
  digest TEXT NOT NULL,
  version INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
CREATE TABLE partner_sessions (
  token TEXT PRIMARY KEY,
  partner_id TEXT NOT NULL REFERENCES partner_logins(partner_id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX partner_sessions_account ON partner_sessions(partner_id);
CREATE INDEX partner_sessions_expiry ON partner_sessions(expires);

CREATE TRIGGER partner_credentials_changed AFTER UPDATE ON partner_logins BEGIN
  DELETE FROM partner_sessions WHERE partner_id=NEW.partner_id;
END;
CREATE TRIGGER partner_access_changed AFTER UPDATE OF status,role ON partner_accounts
WHEN NEW.status<>OLD.status OR NEW.role<>OLD.role BEGIN
  UPDATE partner_logins SET version=version+1 WHERE partner_id=NEW.id;
END;
