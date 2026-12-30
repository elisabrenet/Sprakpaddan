BEGIN;

CREATE TABLE IF NOT EXISTS pond_rewards (
    child_profile_id INTEGER NOT NULL REFERENCES child_profiles(id) ON DELETE CASCADE,
    run_id UUID NOT NULL,
    kind TEXT NOT NULL,
    earned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (child_profile_id, run_id)
);

ALTER TABLE pond_rewards DROP CONSTRAINT IF EXISTS pond_rewards_kind_check;
ALTER TABLE pond_rewards ADD CONSTRAINT pond_rewards_kind_check
    CHECK (kind IN ('lily', 'flower', 'stone', 'reeds', 'mushroom', 'butterfly'));

CREATE TABLE IF NOT EXISTS child_ponds (
    child_profile_id INTEGER PRIMARY KEY REFERENCES child_profiles(id) ON DELETE CASCADE,
    layout JSONB NOT NULL
);

ALTER TABLE child_ponds DROP CONSTRAINT IF EXISTS child_ponds_layout_check;

-- Lägg till en rad över och under den gamla dammen utan att flytta saker relativt grodan.
UPDATE child_ponds
SET layout = '[null,null,null]'::jsonb || layout || '[null,null,null]'::jsonb
WHERE jsonb_array_length(layout) = 9;

ALTER TABLE child_ponds ADD CONSTRAINT child_ponds_layout_check
    CHECK (jsonb_typeof(layout) = 'array' AND jsonb_array_length(layout) = 15 AND layout -> 7 = 'null'::jsonb);

CREATE TABLE IF NOT EXISTS sentence_builder_rounds (
    child_profile_id INTEGER NOT NULL REFERENCES child_profiles(id) ON DELETE CASCADE,
    run_id UUID NOT NULL,
    exercises JSONB NOT NULL CHECK (jsonb_typeof(exercises) = 'array' AND jsonb_array_length(exercises) BETWEEN 1 AND 5),
    completed_count INTEGER NOT NULL DEFAULT 0 CHECK (completed_count BETWEEN 0 AND jsonb_array_length(exercises)),
    expires_at TIMESTAMPTZ NOT NULL DEFAULT now() + interval '24 hours',
    PRIMARY KEY (child_profile_id, run_id)
);

COMMIT;
