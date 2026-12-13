BEGIN;

CREATE TABLE sound_categories (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL
);

CREATE TABLE exercises (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    text TEXT NOT NULL CHECK (btrim(text) <> ''),
    exercise_type TEXT NOT NULL CHECK (
        exercise_type IN ('pronunciation', 'reading', 'word_game')
    ),
    difficulty SMALLINT NOT NULL CHECK (difficulty BETWEEN 1 AND 3),
    audio_path TEXT,
    image_path TEXT
);

CREATE TABLE exercise_sound_categories (
    exercise_id INTEGER NOT NULL
        REFERENCES exercises(id) ON DELETE CASCADE,
    sound_category_id INTEGER NOT NULL
        REFERENCES sound_categories(id) ON DELETE CASCADE,
    PRIMARY KEY (exercise_id, sound_category_id)
);

COMMIT;