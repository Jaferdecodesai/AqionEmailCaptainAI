CREATE TABLE waitlist_signups (
  email TEXT PRIMARY KEY,
  created_at TEXT NOT NULL
);

CREATE TABLE workspace_documents (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  mailbox_id TEXT,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  content_ciphertext TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE account_users (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  account_email TEXT NOT NULL,
  password_hash TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE webauthn_credentials (
  credential_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  public_key TEXT NOT NULL,
  counter INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE webauthn_challenges (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  challenge TEXT NOT NULL,
  kind TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE credential_health (
  mailbox_id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  expires_at TEXT,
  status TEXT NOT NULL,
  notified_for TEXT
);

CREATE TABLE drive_files (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  web_view_link TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE notification_outbox (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  channel TEXT NOT NULL,
  destination TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
