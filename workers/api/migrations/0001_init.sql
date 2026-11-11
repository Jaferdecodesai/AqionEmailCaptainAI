CREATE TABLE workspaces (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL,
  plan_intent TEXT NOT NULL DEFAULT 'one',
  mailbox_cap INTEGER NOT NULL DEFAULT 1,
  billing_status TEXT NOT NULL DEFAULT 'charging_disabled',
  billing_period TEXT NOT NULL DEFAULT 'unconfirmed'
);

CREATE TABLE mailbox_accounts (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  email_address TEXT NOT NULL,
  connection_state TEXT NOT NULL,
  refresh_token_ciphertext TEXT,
  scopes TEXT NOT NULL,
  history_cursor TEXT,
  delta_link TEXT,
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id)
);

CREATE TABLE message_metadata (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  mailbox_id TEXT NOT NULL,
  provider_message_id TEXT NOT NULL,
  provider_thread_id TEXT NOT NULL,
  from_address TEXT NOT NULL,
  to_addresses TEXT NOT NULL,
  subject TEXT NOT NULL,
  internal_date TEXT NOT NULL,
  label_ids TEXT NOT NULL,
  size INTEGER NOT NULL,
  has_attachments INTEGER NOT NULL
);

CREATE TABLE provider_drafts (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  mailbox_id TEXT NOT NULL,
  location TEXT NOT NULL CHECK (location = 'provider'),
  provider_draft_id TEXT NOT NULL,
  subject TEXT NOT NULL,
  to_addresses TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  UNIQUE (workspace_id, idempotency_key)
);

CREATE TABLE reminders (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  mailbox_id TEXT NOT NULL,
  provider_message_id TEXT NOT NULL,
  note TEXT NOT NULL,
  status TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel = 'in_app'),
  scheduled_for TEXT
);

CREATE TABLE consent_records (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  version TEXT NOT NULL,
  accepted_at TEXT NOT NULL
);

CREATE TABLE oauth_transactions (
  state TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  code_verifier_ciphertext TEXT NOT NULL,
  created_at TEXT NOT NULL,
  used_at TEXT
);

CREATE TABLE notification_receipts (
  provider TEXT NOT NULL,
  mailbox_id TEXT NOT NULL,
  notification_id TEXT NOT NULL,
  PRIMARY KEY (provider, mailbox_id, notification_id)
);

CREATE TABLE audit_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  mailbox_id TEXT,
  action TEXT NOT NULL,
  result TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE junk_actions (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  mailbox_id TEXT NOT NULL,
  provider_message_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('move_to_trash', 'undo_trash')),
  previous_label_ids TEXT NOT NULL,
  created_at TEXT NOT NULL
);
