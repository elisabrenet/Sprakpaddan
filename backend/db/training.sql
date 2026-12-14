BEGIN;

-- Saknas en inställningsrad används alla ljudkategorier.
CREATE TABLE IF NOT EXISTS child_training_preferences (
    child_profile_id INTEGER PRIMARY KEY REFERENCES child_profiles(id) ON DELETE CASCADE,
    all_categories BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS child_training_categories (
    child_profile_id INTEGER NOT NULL REFERENCES child_training_preferences(child_profile_id) ON DELETE CASCADE,
    sound_category_id INTEGER NOT NULL REFERENCES sound_categories(id) ON DELETE CASCADE,
    PRIMARY KEY (child_profile_id, sound_category_id)
);

CREATE TABLE IF NOT EXISTS child_reading_preferences (
    child_profile_id INTEGER PRIMARY KEY REFERENCES child_profiles(id) ON DELETE CASCADE,
    difficulty SMALLINT NOT NULL DEFAULT 1 CHECK (difficulty IN (1, 2))
);

COMMIT;
