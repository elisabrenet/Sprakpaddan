BEGIN;

CREATE TABLE IF NOT EXISTS reading_questions (
    exercise_id INTEGER NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
    question TEXT NOT NULL CHECK (btrim(question) <> ''),
    question_number SMALLINT NOT NULL DEFAULT 1 CHECK (question_number BETWEEN 1 AND 3),
    PRIMARY KEY (exercise_id, question_number)
);

CREATE TABLE IF NOT EXISTS reading_choices (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    exercise_id INTEGER NOT NULL,
    question_number SMALLINT NOT NULL DEFAULT 1 CHECK (question_number BETWEEN 1 AND 3),
    position SMALLINT NOT NULL CHECK (position BETWEEN 1 AND 3),
    text TEXT NOT NULL CHECK (btrim(text) <> ''),
    is_correct BOOLEAN NOT NULL
);

CREATE TABLE IF NOT EXISTS reading_answers (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    child_profile_id INTEGER NOT NULL REFERENCES child_profiles(id) ON DELETE CASCADE,
    exercise_id INTEGER NOT NULL REFERENCES exercises(id),
    choice_id INTEGER NOT NULL REFERENCES reading_choices(id),
    run_id UUID NOT NULL,
    request_id UUID NOT NULL,
    is_correct BOOLEAN NOT NULL,
    answered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (child_profile_id, request_id)
);

-- Uppgradera befintliga databaser utan att ändra övnings-, svars- eller historik-id:n.
ALTER TABLE reading_questions ADD COLUMN IF NOT EXISTS question_number SMALLINT
    NOT NULL DEFAULT 1 CHECK (question_number BETWEEN 1 AND 3);
ALTER TABLE reading_choices ADD COLUMN IF NOT EXISTS question_number SMALLINT
    NOT NULL DEFAULT 1 CHECK (question_number BETWEEN 1 AND 3);
ALTER TABLE reading_choices DROP CONSTRAINT IF EXISTS reading_choices_exercise_id_fkey;
ALTER TABLE reading_choices DROP CONSTRAINT IF EXISTS reading_choices_question_fkey;
ALTER TABLE reading_answers DROP CONSTRAINT IF EXISTS reading_answers_exercise_id_fkey;
ALTER TABLE reading_questions DROP CONSTRAINT IF EXISTS reading_questions_pkey;
ALTER TABLE reading_questions ADD PRIMARY KEY (exercise_id, question_number);
ALTER TABLE reading_choices ADD CONSTRAINT reading_choices_question_fkey
    FOREIGN KEY (exercise_id, question_number)
    REFERENCES reading_questions(exercise_id, question_number) ON DELETE CASCADE;
ALTER TABLE reading_answers ADD CONSTRAINT reading_answers_exercise_id_fkey
    FOREIGN KEY (exercise_id) REFERENCES exercises(id);
ALTER TABLE reading_choices DROP CONSTRAINT IF EXISTS reading_choices_exercise_id_position_key;
CREATE UNIQUE INDEX IF NOT EXISTS reading_choices_question_position_idx
    ON reading_choices(exercise_id, question_number, position);
DROP INDEX IF EXISTS reading_one_correct_choice_idx;
CREATE UNIQUE INDEX reading_one_correct_choice_idx
    ON reading_choices(exercise_id, question_number) WHERE is_correct;

CREATE INDEX IF NOT EXISTS reading_answers_run_idx
    ON reading_answers(child_profile_id, run_id, id);

ALTER TABLE exercise_completions ADD COLUMN IF NOT EXISTS reading_attempts INTEGER
    CHECK (reading_attempts > 0);

COMMIT;
