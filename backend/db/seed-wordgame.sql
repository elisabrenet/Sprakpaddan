BEGIN;

CREATE TEMP TABLE seed_wordgame (
    text TEXT PRIMARY KEY,
    image_path TEXT NOT NULL,
    category_codes TEXT[] NOT NULL,
    choices TEXT[] NOT NULL,
    correct_position INTEGER NOT NULL
) ON COMMIT DROP;

INSERT INTO seed_wordgame VALUES
    ('Kyckling', '/img/ordspel1.png#1', ARRAY['tj', 'ng'], ARRAY['Anka', 'Kyckling', 'Katt'], 2),
    ('Stjärna', '/img/ordspel1.png#2', ARRAY['sj', 'rn'], ARRAY['Stjärna', 'Måne', 'Sol'], 1),
    ('Säng', '/img/ordspel1.png#3', ARRAY['ng'], ARRAY['Stol', 'Bord', 'Säng'], 3),
    ('Räv', '/img/ordspel1.png#4', ARRAY['r'], ARRAY['Katt', 'Räv', 'Hund'], 2),
    ('Ring', '/img/ordspel1.png#5', ARRAY['r', 'ng'], ARRAY['Ring', 'Bok', 'Sol'], 1),
    ('Hjärta', '/img/ordspel1.png#6', ARRAY['rt'], ARRAY['Stjärna', 'Ring', 'Hjärta'], 3),
    ('Cykel', '/img/ordspel1.png#7', ARRAY[]::TEXT[], ARRAY['Bil', 'Cykel', 'Buss'], 2),
    ('Björn', '/img/ordspel1.png#8', ARRAY['rn'], ARRAY['Björn', 'Räv', 'Hare'], 1),
    ('Böcker', '/img/ordspel1.png#9', ARRAY['r'], ARRAY['Pennor', 'Bord', 'Böcker'], 3),
    ('Skog', '/img/ordspel1.png#10', ARRAY[]::TEXT[], ARRAY['Sjö', 'Skog', 'Berg'], 2),
    ('Katt', '/img/ordspel1.png#11', ARRAY[]::TEXT[], ARRAY['Katt', 'Hund', 'Räv'], 1),
    ('Mus', '/img/ordspel1.png#12', ARRAY[]::TEXT[], ARRAY['Hare', 'Katt', 'Mus'], 3),
    ('Bord', '/img/ordspel1.png#13', ARRAY['rd'], ARRAY['Bord', 'Säng', 'Stol'], 1),
    ('Hare', '/img/ordspel1.png#14', ARRAY['r'], ARRAY['Mus', 'Hare', 'Räv'], 2),
    ('Kjol', '/img/ordspel1.png#15', ARRAY['tj'], ARRAY['Tröja', 'Byxor', 'Kjol'], 3),
    ('Kruka', '/img/ordspel1.png#16', ARRAY['r'], ARRAY['Kruka', 'Glas', 'Skål'], 1),
    ('Tårta', '/img/ordspel1.png#17', ARRAY['rt'], ARRAY['Bulle', 'Tårta', 'Glass'], 2);

INSERT INTO exercises (text, exercise_type, difficulty, image_path)
SELECT s.text, 'word_game', 1, s.image_path FROM seed_wordgame s
WHERE NOT EXISTS (SELECT 1 FROM exercises e WHERE e.text = s.text AND e.exercise_type = 'word_game');

UPDATE exercises e
SET image_path = s.image_path
FROM seed_wordgame s
WHERE e.text = s.text AND e.exercise_type = 'word_game'
  AND e.image_path IS DISTINCT FROM s.image_path;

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
