BEGIN;
CREATE TEMP TABLE seed_reading_level2 (
    text TEXT PRIMARY KEY, question TEXT NOT NULL, categories TEXT[] NOT NULL,
    choices TEXT[] NOT NULL, correct_position INTEGER NOT NULL, audio_path TEXT NOT NULL
) ON COMMIT DROP;

INSERT INTO seed_reading_level2 VALUES
('Ett barn går från gården till sjön. Vid vattnet ser barnet en räv. Räven springer sedan in i skogen.',
 'Vart springer räven?', ARRAY['r','rn','rd','sj'], ARRAY['Till gården','In i skogen','Ner i sjön'], 2, '/audio/lasning-niva2-raven.mp3'),
('Maja hittar en ring under sin säng. Hon lägger ringen och en pärla på bordet. Sedan hämtar hon en liten ask till dem.',
 'Var lägger Maja ringen först?', ARRAY['r','ng','rl','rd'], ARRAY['I en ask','Under sängen','På bordet'], 3, '/audio/lasning-niva2-ringen.mp3'),
('Sara tar på sig en svart kjol. Hon borstar håret och ser en stjärna genom fönstret. Sedan går hon ut på gården.',
 'Vilken färg har Saras kjol?', ARRAY['r','rt','tj','rs','sj','rn','rd'], ARRAY['Svart','Gul','Blå'], 1, '/audio/lasning-niva2-kjolen.mp3');

INSERT INTO exercises (text, exercise_type, difficulty, audio_path)
SELECT s.text, 'reading', 2, s.audio_path FROM seed_reading_level2 s
WHERE NOT EXISTS (SELECT 1 FROM exercises e WHERE e.text = s.text AND e.exercise_type = 'reading');

UPDATE exercises e SET audio_path = s.audio_path FROM seed_reading_level2 s
WHERE e.text = s.text AND e.exercise_type = 'reading' AND e.difficulty = 2
  AND e.audio_path IS DISTINCT FROM s.audio_path;

INSERT INTO reading_questions (exercise_id, question)
SELECT e.id, s.question FROM seed_reading_level2 s JOIN exercises e ON e.text = s.text AND e.exercise_type = 'reading'
ON CONFLICT (exercise_id, question_number) DO NOTHING;
INSERT INTO reading_choices (exercise_id, position, text, is_correct)
SELECT e.id, p.position, s.choices[p.position], p.position = s.correct_position
FROM seed_reading_level2 s JOIN exercises e ON e.text = s.text AND e.exercise_type = 'reading'
CROSS JOIN generate_series(1, 3) AS p(position)
ON CONFLICT (exercise_id, question_number, position) DO NOTHING;
INSERT INTO exercise_sound_categories (exercise_id, sound_category_id)
SELECT e.id, sc.id FROM seed_reading_level2 s JOIN exercises e ON e.text = s.text AND e.exercise_type = 'reading'
JOIN sound_categories sc ON sc.code = ANY(s.categories)
ON CONFLICT DO NOTHING;
COMMIT;
