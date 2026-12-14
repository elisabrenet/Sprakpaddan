BEGIN;

-- Kan köras efter schema.sql, även i en databas med befintliga övningar.
CREATE TABLE IF NOT EXISTS parent_accounts (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email TEXT NOT NULL UNIQUE CHECK (email = lower(btrim(email))),
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS parent_sessions (
    token_hash TEXT PRIMARY KEY,
    parent_account_id INTEGER NOT NULL
        REFERENCES parent_accounts(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS parent_sessions_account_idx
    ON parent_sessions(parent_account_id);
CREATE INDEX IF NOT EXISTS parent_sessions_expiry_idx
    ON parent_sessions(expires_at);

CREATE TABLE IF NOT EXISTS parent_panel_codes (
    parent_account_id INTEGER PRIMARY KEY REFERENCES parent_accounts(id) ON DELETE CASCADE,
    code_hash TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS parent_panel_grants (
    token_hash TEXT PRIMARY KEY,
    session_hash TEXT NOT NULL REFERENCES parent_sessions(token_hash) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL
);
COMMIT;
