-- STAGED LAB SCHEMA ONLY. Not an approved production migration.
-- Additive; no changes to monitoring, inventory, legacy grants or device credentials.
CREATE SCHEMA monitor_auth;
CREATE TABLE monitor_auth.accounts (
 username text PRIMARY KEY CHECK (username ~ '^[a-z0-9][a-z0-9._-]{2,63}$'),
 password_hash text NOT NULL, revision bigint NOT NULL DEFAULT 1,
 enabled boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE monitor_auth.grants (
 id uuid PRIMARY KEY, username text NOT NULL REFERENCES monitor_auth.accounts,
 client_id uuid NOT NULL, server_id text NOT NULL, refresh_hash text UNIQUE NOT NULL,
 previous_hash text, pending_id uuid, pending_response jsonb, last_ack_id uuid,
 account_revision bigint NOT NULL, revoked_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((pending_id IS NULL AND pending_response IS NULL AND previous_hash IS NULL) OR
        (pending_id IS NOT NULL AND pending_response IS NOT NULL AND previous_hash IS NOT NULL))
);
CREATE INDEX grants_account ON monitor_auth.grants(username);
CREATE TABLE monitor_auth.used_refresh (
 token_hash text PRIMARY KEY, grant_id uuid NOT NULL REFERENCES monitor_auth.grants ON DELETE CASCADE
);
CREATE TABLE monitor_auth.sessions (
 token_hash text PRIMARY KEY, kind text NOT NULL CHECK(kind IN ('viewer','admin')),
 grant_id uuid REFERENCES monitor_auth.grants ON DELETE CASCADE, client_id uuid NOT NULL,
 expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((kind='admin')=(grant_id IS NOT NULL))
);
CREATE INDEX sessions_expiry ON monitor_auth.sessions(expires_at);
CREATE TABLE monitor_auth.recovery (
 token_hash text PRIMARY KEY, username text NOT NULL REFERENCES monitor_auth.accounts,
 used_at timestamptz
);
CREATE TABLE monitor_auth.proofs (
 token_hash text PRIMARY KEY, grant_id uuid NOT NULL REFERENCES monitor_auth.grants,
 action text NOT NULL, payload_hash text NOT NULL, expires_at timestamptz NOT NULL, used_at timestamptz
);
CREATE TABLE monitor_auth.audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(),
 event text NOT NULL, grant_id uuid, username text, client_id uuid
);
CREATE TABLE monitor_auth.rate_limits (
 key_hash text PRIMARY KEY, attempts integer NOT NULL, window_start timestamptz NOT NULL
);
-- Password/refresh/reset secrets and HTTP bodies must never be written to audit.
