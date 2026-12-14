BEGIN;

CREATE TABLE IF NOT EXISTS wordgame_questions (
    exercise_id INTEGER PRIMARY KEY REFERENCES exercises(id) ON DELETE CASCADE,
    question TEXT NOT NULL CHECK (btrim(question) <> '')
);

CREATE TABLE IF NOT EXISTS wordgame_choices (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    exercise_id INTEGER NOT NULL REFERENCES wordgame_questions(exercise_id) ON DELETE CASCADE,
    position SMALLINT NOT NULL CHECK (position BETWEEN 1 AND 3),
    text TEXT NOT NULL CHECK (btrim(text) <> ''),
    is_correct BOOLEAN NOT NULL,
    UNIQUE (exercise_id, position)
);

CREATE UNIQUE INDEX IF NOT EXISTS wordgame_one_correct_choice_idx
    ON wordgame_choices(exercise_id) WHERE is_correct;

CREATE TABLE IF NOT EXISTS wordgame_answers (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    child_profile_id INTEGER NOT NULL REFERENCES child_profiles(id) ON DELETE CASCADE,
    exercise_id INTEGER NOT NULL REFERENCES wordgame_questions(exercise_id),
    choice_id INTEGER NOT NULL REFERENCES wordgame_choices(id),
    run_id UUID NOT NULL,
    request_id UUID NOT NULL,
    is_correct BOOLEAN NOT NULL,
    answered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (child_profile_id, request_id)
);

CREATE INDEX IF NOT EXISTS wordgame_answers_run_idx
    ON wordgame_answers(child_profile_id, run_id, id);

ALTER TABLE exercise_completions ADD COLUMN IF NOT EXISTS wordgame_attempts INTEGER
    CHECK (wordgame_attempts > 0);

COMMIT;
