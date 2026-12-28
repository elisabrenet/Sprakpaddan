BEGIN;

CREATE TEMP TABLE seed_reading_pairs (
    slug TEXT PRIMARY KEY,
    category_code TEXT NOT NULL,
    level1_text TEXT NOT NULL,
    level2_text TEXT NOT NULL,
    question TEXT NOT NULL,
    choices TEXT[] NOT NULL,
    correct_position INTEGER NOT NULL
) ON COMMIT DROP;

INSERT INTO seed_reading_pairs VALUES
('roboten', 'r',
 'Rami ritar en robot.',
 'Rami ritar en robot. Roboten har tre armar och stora fötter. Rami sätter teckningen på väggen.',
 'Vad ritar Rami?', ARRAY['En raket', 'En robot', 'En räv'], 2),
('skidorna', 'sj',
 'Vi åker skidor i backen.',
 'Vi åker skidor i backen. När vi kommer ner stannar vi och vilar. Sedan tar vi liften upp igen.',
 'Vad åker vi?', ARRAY['Skidor', 'Pulka', 'Skridskor'], 1),
('middagen', 'tj',
 'Vi äter köttbullar till middag.',
 'Vi äter köttbullar till middag. Till maten får vi potatis och sås. Efter maten hjälps vi åt att duka av.',
 'Vad äter vi till middag?', ARRAY['Pannkakor', 'Soppa', 'Köttbullar'], 3),
('bollen', 'ng',
 'Hunden fångar en boll.',
 'Hunden fångar en boll. Sedan springer hunden tillbaka med bollen i munnen. Vi leker en stund till på gräset.',
 'Vad fångar hunden?', ARRAY['En pinne', 'En boll', 'En vante'], 2),
('ornen', 'rn',
 'Barnet ser en örn.',
 'Barnet ser en örn. Örnen flyger över skogen med stora vingar. Barnet följer fågeln med blicken.',
 'Vilken fågel ser barnet?', ARRAY['En anka', 'En uggla', 'En örn'], 3),
('frona', 'rd',
 'Maja planterar frön i jorden.',
 'Maja planterar frön i jorden. Hon vattnar dem med en liten kanna. Krukan får stå i fönstret där det är ljust.',
 'Var planterar Maja fröna?', ARRAY['I jorden', 'I sanden', 'I vattnet'], 1),
('filmen', 'rt',
 'Filmen börjar om en kvart.',
 'Filmen börjar om en kvart. Vi köper popcorn och hittar våra platser. Sedan väntar vi på att lamporna ska släckas.',
 'När börjar filmen?', ARRAY['Om en timme', 'Om en minut', 'Om en kvart'], 3),
('fotbollen', 'rs',
 'På torsdag spelar vi fotboll.',
 'På torsdag spelar vi fotboll. Vi möter ett lag från en annan skola. Efter matchen samlas vi och äter frukt.',
 'Vilken dag spelar vi fotboll?', ARRAY['Måndag', 'Torsdag', 'Lördag'], 2),
('badet', 'rl',
 'Det är härligt att bada.',
 'Det är härligt att bada. Vattnet i sjön är varmt. Efter badet sitter vi på stranden och äter våra smörgåsar.',
 'Vad tycker vi är härligt?', ARRAY['Att bada', 'Att cykla', 'Att läsa'], 1);

CREATE TEMP TABLE seed_reading_variants ON COMMIT DROP AS
SELECT s.*, v.difficulty, v.text,
       '/audio/lasning-' || s.slug || '-niva' || v.difficulty || '.mp3' AS audio_path
FROM seed_reading_pairs s
CROSS JOIN LATERAL (VALUES (1, s.level1_text), (2, s.level2_text)) v(difficulty, text);

INSERT INTO exercises (text, exercise_type, difficulty, audio_path)
SELECT s.text, 'reading', s.difficulty, s.audio_path FROM seed_reading_variants s
WHERE NOT EXISTS (
    SELECT 1 FROM exercises e WHERE e.text = s.text AND e.exercise_type = 'reading'
);

UPDATE exercises e SET audio_path = s.audio_path FROM seed_reading_variants s
WHERE e.text = s.text AND e.exercise_type = 'reading' AND e.difficulty = s.difficulty
  AND e.audio_path IS DISTINCT FROM s.audio_path;

INSERT INTO reading_questions (exercise_id, question)
SELECT e.id, s.question FROM seed_reading_variants s
JOIN exercises e ON e.text = s.text AND e.exercise_type = 'reading' AND e.difficulty = s.difficulty
ON CONFLICT (exercise_id, question_number) DO NOTHING;

INSERT INTO reading_choices (exercise_id, position, text, is_correct)
SELECT e.id, p.position, s.choices[p.position], p.position = s.correct_position
FROM seed_reading_variants s
JOIN exercises e ON e.text = s.text AND e.exercise_type = 'reading' AND e.difficulty = s.difficulty
CROSS JOIN generate_series(1, 3) AS p(position)
ON CONFLICT (exercise_id, question_number, position) DO NOTHING;

INSERT INTO exercise_sound_categories (exercise_id, sound_category_id)
SELECT e.id, sc.id FROM seed_reading_variants s
JOIN exercises e ON e.text = s.text AND e.exercise_type = 'reading' AND e.difficulty = s.difficulty
JOIN sound_categories sc ON sc.code = s.category_code
ON CONFLICT DO NOTHING;

COMMIT;
