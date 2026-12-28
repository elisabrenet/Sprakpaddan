BEGIN;

CREATE TEMP TABLE seed_reading (
    text TEXT PRIMARY KEY,
    question TEXT NOT NULL,
    audio_path TEXT NOT NULL,
    category_code TEXT NOT NULL,
    choices TEXT[] NOT NULL,
    correct_position INTEGER NOT NULL
) ON COMMIT DROP;

INSERT INTO seed_reading VALUES
    ('Vi såg en räv.', 'Vilket djur såg vi?', '/audio/visågenräv2.mp3', 'r', ARRAY['Räv', 'Hare', 'Katt'], 1),
    ('Vi badar i sjön.', 'Var badar vi?', '/audio/Vibadarisjön.mp3', 'sj', ARRAY['I badkaret', 'I sjön', 'I havet'], 2),
    ('Min kjol är gul.', 'Vilken färg har kjolen?', '/audio/minkjolärgul.mp3', 'tj', ARRAY['Blå', 'Grön', 'Gul'], 3),
    ('Min säng är mjuk.', 'Hur känns sängen?', '/audio/minsängärmjuk.mp3', 'ng', ARRAY['Hård', 'Mjuk', 'Kall'], 2),
    ('Ett barn leker ute.', 'Var leker barnet?', '/audio/ettbarnlekerute.mp3', 'rn', ARRAY['Ute', 'Inne', 'I bilen'], 1),
    ('Glaset står på bordet.', 'Vad står på bordet?', '/audio/glasetstårpåbordet .mp3', 'rd', ARRAY['En bok', 'En lampa', 'Ett glas'], 3),
    ('Katten är svart.', 'Vilken färg har katten?', '/audio/kattenärsvart.mp3', 'rt', ARRAY['Vit', 'Svart', 'Grå'], 2),
    ('Min borste ligger i badrummet.', 'Var ligger borsten?', '/audio/minborsteliggeribadrum.mp3', 'rs', ARRAY['I badrummet', 'I köket', 'I sovrummet'], 1),
    ('Jag hittade en pärla.', 'Vad hittade jag?', '/audio/jaghittadeenpärla.mp3', 'rl', ARRAY['En nyckel', 'En sten', 'En pärla'], 3);

INSERT INTO exercises (text, exercise_type, difficulty, audio_path)
SELECT s.text, 'reading', 1, s.audio_path FROM seed_reading s
WHERE NOT EXISTS (SELECT 1 FROM exercises e WHERE e.text = s.text AND e.exercise_type = 'reading');

INSERT INTO reading_questions (exercise_id, question)
SELECT e.id, s.question FROM seed_reading s
JOIN exercises e ON e.text = s.text AND e.exercise_type = 'reading'
ON CONFLICT (exercise_id, question_number) DO NOTHING;

INSERT INTO reading_choices (exercise_id, position, text, is_correct)
SELECT e.id, p.position, s.choices[p.position], p.position = s.correct_position
FROM seed_reading s
JOIN exercises e ON e.text = s.text AND e.exercise_type = 'reading'
CROSS JOIN generate_series(1, 3) AS p(position)
ON CONFLICT (exercise_id, question_number, position) DO NOTHING;

INSERT INTO exercise_sound_categories (exercise_id, sound_category_id)
SELECT e.id, sc.id FROM seed_reading s
JOIN exercises e ON e.text = s.text AND e.exercise_type = 'reading'
JOIN sound_categories sc ON sc.code = s.category_code
ON CONFLICT DO NOTHING;

COMMIT;
