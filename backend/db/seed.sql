BEGIN;

INSERT INTO sound_categories (code, name)
VALUES
    ('r', 'R-ljud'),
    ('sj', 'SJ-ljud'),
    ('tj', 'TJ-ljud'),
    ('ng', 'NG-ljud'),
    ('rn', 'RN-ljud')
ON CONFLICT (code) DO NOTHING;

INSERT INTO exercises (
    text,
    exercise_type,
    difficulty,
    audio_path
)
SELECT
    seed.text,
    'pronunciation',
    1,
    seed.audio_path
FROM (
    VALUES
        ('Vi såg en räv.', '/audio/visågenräv2.mp3'),
        ('Vi såg en hare.', '/audio/visågenhare.mp3'),
        ('Musen satt i en bur.', '/audio/musensattienbur.mp3')
) AS seed(text, audio_path)
WHERE NOT EXISTS (
    SELECT 1
    FROM exercises
    WHERE exercises.text = seed.text
      AND exercises.exercise_type = 'pronunciation'
);

UPDATE exercises
SET audio_path = '/audio/visågenräv2.mp3'
WHERE text = 'Vi såg en räv.'
  AND exercise_type = 'pronunciation'
  AND audio_path = '/audio/visågenräv1.mp3';

INSERT INTO exercise_sound_categories (
    exercise_id,
    sound_category_id
)
SELECT exercises.id, sound_categories.id
FROM exercises
CROSS JOIN sound_categories
WHERE sound_categories.code = 'r'
  AND exercises.exercise_type = 'pronunciation'
  AND exercises.text IN (
      'Vi såg en räv.',
      'Vi såg en hare.',
      'Musen satt i en bur.'
  )
ON CONFLICT DO NOTHING;

COMMIT;
