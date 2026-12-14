BEGIN;

CREATE TEMP TABLE seed_wordgame (
    text TEXT PRIMARY KEY,
    image_path TEXT NOT NULL,
    category_codes TEXT[] NOT NULL,
    choices TEXT[] NOT NULL,
    correct_position INTEGER NOT NULL
) ON COMMIT DROP;

INSERT INTO seed_wordgame VALUES
    ('Ring', '/wordgame/ring.svg', ARRAY['r', 'ng'], ARRAY['Ring', 'Bok', 'Sol'], 1),
    ('Räv', '/wordgame/fox.svg', ARRAY['r'], ARRAY['Katt', 'Räv', 'Hund'], 2),
    ('Säng', '/wordgame/bed.svg', ARRAY['ng'], ARRAY['Stol', 'Bord', 'Säng'], 3),
    ('Stjärna', '/wordgame/star.svg', ARRAY['sj', 'rn'], ARRAY['Stjärna', 'Måne', 'Sol'], 1),
    ('Kyckling', '/wordgame/chicken.svg', ARRAY['tj', 'ng'], ARRAY['Anka', 'Kyckling', 'Katt'], 2),
    ('Hjärta', '/wordgame/heart.svg', ARRAY['rt'], ARRAY['Stjärna', 'Ring', 'Hjärta'], 3);

INSERT INTO exercises (text, exercise_type, difficulty, image_path)
SELECT s.text, 'word_game', 1, s.image_path FROM seed_wordgame s
WHERE NOT EXISTS (SELECT 1 FROM exercises e WHERE e.text = s.text AND e.exercise_type = 'word_game');

INSERT INTO wordgame_questions (exercise_id, question)
SELECT e.id, 'Vilket ord passar till bilden?' FROM seed_wordgame s
JOIN exercises e ON e.text = s.text AND e.exercise_type = 'word_game'
ON CONFLICT (exercise_id) DO NOTHING;

INSERT INTO wordgame_choices (exercise_id, position, text, is_correct)
SELECT e.id, p.position, s.choices[p.position], p.position = s.correct_position
FROM seed_wordgame s
JOIN exercises e ON e.text = s.text AND e.exercise_type = 'word_game'
CROSS JOIN generate_series(1, 3) AS p(position)
ON CONFLICT (exercise_id, position) DO NOTHING;

INSERT INTO exercise_sound_categories (exercise_id, sound_category_id)
SELECT e.id, sc.id FROM seed_wordgame s
JOIN exercises e ON e.text = s.text AND e.exercise_type = 'word_game'
JOIN sound_categories sc ON sc.code = ANY(s.category_codes)
ON CONFLICT DO NOTHING;

COMMIT;
