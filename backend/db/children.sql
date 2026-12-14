BEGIN;

CREATE TABLE IF NOT EXISTS child_profiles (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    parent_account_id INTEGER NOT NULL
        REFERENCES parent_accounts(id) ON DELETE CASCADE,
    nickname TEXT NOT NULL CHECK (char_length(btrim(nickname)) BETWEEN 1 AND 30),
    avatar TEXT NOT NULL CHECK (avatar IN ('frog', 'cat', 'fox', 'bear', 'owl')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS child_profiles_parent_nickname_idx
    ON child_profiles(parent_account_id, lower(nickname));

COMMIT;
