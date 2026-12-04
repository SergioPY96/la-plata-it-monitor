-- Autorizaciones administrativas independientes del monitoreo; no habilita equipos.
CREATE TABLE admin_authorizations (
 id uuid PRIMARY KEY, token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[a-f0-9]{64}$'),
 issuer_hash text NOT NULL CHECK (issuer_hash ~ '^[a-f0-9]{64}$'),
 client_label text NOT NULL CHECK (length(client_label) BETWEEN 1 AND 80),
 created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL,
 revoked_at timestamptz, CHECK (expires_at>created_at)
);
CREATE TABLE admin_sessions (
 id uuid PRIMARY KEY, authorization_id uuid NOT NULL REFERENCES admin_authorizations(id),
 token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[a-f0-9]{64}$'),
 created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL,
 CHECK (expires_at>created_at)
);
CREATE INDEX admin_sessions_authorization_idx ON admin_sessions(authorization_id,created_at DESC);
CREATE TABLE admin_authorization_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 authorization_id uuid REFERENCES admin_authorizations(id),
 action text NOT NULL CHECK (action IN ('authorized','session_issued','revoked')),
 actor text NOT NULL CHECK (actor IN ('administrator','authorized_client')),
 created_at timestamptz NOT NULL DEFAULT now()
);
