BEGIN;

CREATE TABLE IF NOT EXISTS exercise_completions (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    child_profile_id INTEGER NOT NULL REFERENCES child_profiles(id) ON DELETE CASCADE,
    exercise_id INTEGER NOT NULL REFERENCES exercises(id),
    request_id UUID NOT NULL,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (child_profile_id, request_id)
);

CREATE INDEX IF NOT EXISTS exercise_completions_history_idx
    ON exercise_completions(child_profile_id, completed_at DESC, id DESC);

COMMIT;
