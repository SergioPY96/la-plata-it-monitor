-- Appended to the consolidated candidate 021, inside the protected migration transaction.
-- Exactly one account, including disabled accounts: there is no user-management API.
CREATE UNIQUE INDEX accounts_single_support_account ON monitor_auth.accounts ((true));
CREATE TABLE monitor_auth.initial_provision (
 username text PRIMARY KEY REFERENCES monitor_auth.accounts,
 receipt jsonb NOT NULL,
 activated_at timestamptz
);
CREATE TABLE monitor_auth.recovery_batches (
 id uuid PRIMARY KEY,
 username text NOT NULL REFERENCES monitor_auth.accounts,
 grant_id uuid NOT NULL REFERENCES monitor_auth.grants,
 account_revision bigint NOT NULL,
 code_hashes text[], ciphertext text,
 cipher_sha256 text NOT NULL CHECK(cipher_sha256 ~ '^[a-f0-9]{64}$'),
 recipient_sha256 text NOT NULL CHECK(recipient_sha256 ~ '^[a-f0-9]{64}$'),
 custody_ack_hash text NOT NULL CHECK(custody_ack_hash ~ '^[a-f0-9]{64}$'),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','activated','expired')),
 expires_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (CASE WHEN state='pending' THEN code_hashes IS NOT NULL AND cardinality(code_hashes)=8 AND ciphertext IS NOT NULL
        ELSE code_hashes IS NULL AND ciphertext IS NULL END)
);
CREATE UNIQUE INDEX recovery_one_pending ON monitor_auth.recovery_batches(username) WHERE state='pending';
REVOKE ALL ON SCHEMA monitor_auth FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA monitor_auth FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA monitor_auth FROM PUBLIC;
